"""Bids API – search/fetch from GeM, list stored bids, crawl config, analyze, documents."""

from typing import Any, Dict, List, Optional
import io

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import Response
from pydantic import BaseModel, Field

from app.services.gem_bidplus_client import fetch_gem_raw_debug
from app.services.bid_service import (
    fetch_and_store_bids,
    list_bids,
    get_crawl_config,
    update_crawl_config,
    trigger_crawl,
    get_bid_by_id,
    get_bid_doc,
    set_analysis_reviewed,
    run_analyze_for_bid,
    run_decision_for_bid,
    get_decision_for_bid,
    get_top_recommended_bids,
)
from app.services.response_service import list_responses_for_bid, create_response as svc_create_response
from app.services.notification_service import create_notification
from app.database import MongoDB, Collections
from app.config import settings
from app.api.v1.auth import current_active_user
from app.api.deps.organization import get_active_organization_id
from app.models.user import User
from app.agents.writer_agent import generate_bid_docx, generate_bid_pdf, generate_compliance_excel
from app.services.storage_service import get_local_pdf_path, get_s3_presigned_url
from app.services.analytics_service import get_price_comparison_for_bid
from app.services.cache_service import invalidate_dashboard_cache
from app.rate_limit import check_ai_rate_limit
from app.services.document_readiness_service import compute_document_readiness
from app.services import tender_vault_service as vault_svc

router = APIRouter(prefix="/bids", tags=["Bids"])


class SearchRequest(BaseModel):
    keyword: str = ""
    max_pages: int = Field(default=3, ge=1, le=10)


class SearchResponse(BaseModel):
    keyword: str
    fetched: int
    stored: int
    analyzed: int
    bid_numbers: Optional[List[str]] = None
    stored_bid_ids: Optional[List[str]] = None


class CrawlConfigRequest(BaseModel):
    keywords: List[str] = Field(default=["laptop", "computer", "UPS", "AC"], max_length=20)
    max_pages: int = Field(default=3, ge=1, le=10)


@router.post("/search", response_model=SearchResponse)
async def search_bids(
    body: SearchRequest,
    current_user: User = Depends(current_active_user),
    active_org_id: str = Depends(get_active_organization_id),
) -> Dict[str, Any]:
    """
    Live fetch from GeM for keyword, store in MongoDB. Fresh session per request = no expiry.
    For scalable flow: use scheduled crawl + GET /bids (search from MongoDB).
    """
    try:
        result = await fetch_and_store_bids(
            keyword=body.keyword,
            max_pages=body.max_pages,
            organization_ids_to_tag=[active_org_id],
        )
        stored = result.get("stored", 0)
        if stored > 0:
            from urllib.parse import quote

            keyword = result.get("keyword", body.keyword)
            bid_numbers = result.get("bid_numbers", [])
            stored_ids = result.get("stored_bid_ids") or []
            bid_list = ", ".join(bid_numbers[:10])
            if len(bid_numbers) > 10:
                bid_list += f" (+{len(bid_numbers) - 10} more)"
            body_text = f"Keyword: {keyword}\n{stored} new bid(s) fetched.\nBid numbers: {bid_list or 'N/A'}"
            q = quote(keyword or "", safe="")
            if stored_ids:
                primary = str(stored_ids[0])
                link = f"/bids/{primary}?from=fetch"
                body_text += "\nTap to open the first new bid in your workspace."
            else:
                link = f"/bids?q={q}" if q else "/bids"
            await create_notification(
                user_id=str(current_user.id),
                title="New bids fetched",
                body=body_text,
                notification_type="info",
                link=link,
            )
        await invalidate_dashboard_cache(active_org_id)
        return result
    except Exception as e:
        err_msg = str(e)
        if "playwright" in err_msg.lower() or "executable" in err_msg.lower():
            err_msg = "Browser automation not available. Run: playwright install chromium"
        elif "timeout" in err_msg.lower():
            err_msg = "GeM request timed out. Try again with a shorter keyword."
        raise HTTPException(status_code=500, detail=err_msg)


@router.get("", response_model=List[Dict[str, Any]])
async def get_bids(
    keyword: Optional[str] = None,
    limit: int = 50,
    current_user: User = Depends(current_active_user),
    active_org_id: str = Depends(get_active_organization_id),
):
    """List stored bids from MongoDB (from scheduled crawl or live fetch)."""
    return await list_bids(
        keyword=keyword,
        limit=max(1, min(limit, 200)),
        organization_id=active_org_id,
    )


@router.get("/crawl-config", include_in_schema=True)
async def get_crawl_config_api(
    current_user: User = Depends(current_active_user),
    active_org_id: str = Depends(get_active_organization_id),
):
    """Get configured keywords for scheduled crawl (per doc Module 3)."""
    return await get_crawl_config(active_org_id)


@router.put("/crawl-config")
async def put_crawl_config_api(
    body: CrawlConfigRequest,
    current_user: User = Depends(current_active_user),
    active_org_id: str = Depends(get_active_organization_id),
):
    """Update keywords for scheduled crawl. Celery runs hourly."""
    await update_crawl_config(keywords=body.keywords, max_pages=body.max_pages, organization_id=active_org_id)
    return {"keywords": body.keywords, "max_pages": body.max_pages}


@router.get("/debug-gem", include_in_schema=settings.DEBUG)
async def debug_gem_response(
    keyword: str = "laptop",
    page: int = 1,
    current_user: User = Depends(current_active_user),
):
    """Debug: see raw GeM response. Only available when DEBUG=true."""
    if not settings.DEBUG:
        raise HTTPException(status_code=404, detail="Not found")
    result = await fetch_gem_raw_debug(keyword=keyword, page_num=page)
    return result


@router.post("/crawl-now")
async def crawl_now_api(
    current_user: User = Depends(current_active_user),
    active_org_id: str = Depends(get_active_organization_id),
):
    """Trigger scheduled crawl immediately (runs in background)."""
    user_id = str(current_user.id) if current_user.id else None
    task_id = await trigger_crawl(user_id=user_id, organization_ids_to_tag=[active_org_id])
    return {"task_id": task_id, "message": "Crawl started. Check bids in a few minutes."}


@router.get("/recommendations/top", response_model=List[Dict[str, Any]])
async def get_top_recommended(
    limit: int = 3,
    days: int = 7,
    current_user: User = Depends(current_active_user),
    active_org_id: str = Depends(get_active_organization_id),
):
    """Top-N recommended bids to pursue in the recent period."""
    limit = max(1, min(limit, 10))
    days = max(0, min(days, 60))
    return await get_top_recommended_bids(limit=limit, days=days, organization_id=active_org_id)


@router.get("/{bid_id}")
async def get_bid(
    bid_id: str,
    current_user: User = Depends(current_active_user),
    active_org_id: str = Depends(get_active_organization_id),
):
    """Get single bid by ID."""
    bid = await get_bid_by_id(bid_id, organization_id=active_org_id)
    if not bid:
        raise HTTPException(status_code=404, detail="Bid not found")
    return bid


@router.get("/{bid_id}/similar")
async def get_similar_bids(
    bid_id: str,
    limit: int = 5,
    current_user: User = Depends(current_active_user),
    active_org_id: str = Depends(get_active_organization_id),
):
    """Find bids similar to this one using vector similarity (Qdrant + OpenAI embeddings)."""
    bid = await get_bid_by_id(bid_id, organization_id=active_org_id)
    if not bid:
        raise HTTPException(status_code=404, detail="Bid not found")
    from app.services.vector_service import find_similar_bids as vector_find
    similar_ids = vector_find(bid_id, bid, limit=max(1, min(limit, 20)))
    if not similar_ids:
        return []
    results = []
    for item in similar_ids:
        similar_bid = await get_bid_by_id(item["bid_id"], organization_id=active_org_id)
        if similar_bid:
            results.append({**similar_bid, "similarity_score": item["score"]})
    return results


class PatchBidBody(BaseModel):
    analysis_reviewed: Optional[bool] = None


@router.patch("/{bid_id}")
async def patch_bid(
    bid_id: str,
    body: PatchBidBody,
    current_user: User = Depends(current_active_user),
    active_org_id: str = Depends(get_active_organization_id),
):
    """Update bid (e.g. mark analysis as reviewed)."""
    bid = await get_bid_by_id(bid_id, organization_id=active_org_id)
    if not bid:
        raise HTTPException(status_code=404, detail="Bid not found")
    if body.analysis_reviewed is True:
        await set_analysis_reviewed(bid_id, organization_id=active_org_id)
        return await get_bid_by_id(bid_id, organization_id=active_org_id)
    raise HTTPException(status_code=400, detail="No valid update")


@router.get("/{bid_id}/price-comparison")
async def get_bid_price_comparison(
    bid_id: str,
    current_user: User = Depends(current_active_user),
    active_org_id: str = Depends(get_active_organization_id),
):
    """Market price comparison for this bid (GeM = bid value, other sites = placeholders)."""
    bid = await get_bid_by_id(bid_id, organization_id=active_org_id)
    if not bid:
        raise HTTPException(status_code=404, detail="Bid not found")
    return await get_price_comparison_for_bid(bid)


@router.get("/{bid_id}/pdf-url")
async def get_bid_pdf_url(
    bid_id: str,
    current_user: User = Depends(current_active_user),
    active_org_id: str = Depends(get_active_organization_id),
):
    """Get PDF URL for bid. For S3: presigned URL. For local: API path."""
    bid = await get_bid_by_id(bid_id, organization_id=active_org_id)
    if not bid:
        raise HTTPException(status_code=404, detail="Bid not found")
    path = bid.get("pdf_stored_path")
    if not path:
        raise HTTPException(status_code=404, detail="No stored PDF")

    if path.startswith("http://") or path.startswith("https://"):
        presigned = get_s3_presigned_url(path)
        if presigned:
            return {"url": presigned}
        return {"url": path}  # fallback to raw URL
    base = "/api/v1"
    return {"url": f"{base}{path}" if path.startswith("/") else f"{base}/{path}"}


@router.post("/{bid_id}/analyze")
async def analyze_bid(
    request: Request,
    bid_id: str,
    current_user: User = Depends(current_active_user),
    active_org_id: str = Depends(get_active_organization_id),
):
    """Run Analyzer + Compliance agents for this bid. Rate-limited to protect AI billing."""
    import logging
    log = logging.getLogger(__name__)
    log.info("Analyze request for bid_id=%s (user=%s)", bid_id[:24] if bid_id else "?", getattr(current_user, "email", "?"))
    client_ip = request.client.host if request.client else "unknown"
    if not check_ai_rate_limit(client_ip, "analyze"):
        raise HTTPException(status_code=429, detail="Too many analysis requests. Try again in a minute.")
    if not settings.OPENAI_API_KEY:
        raise HTTPException(
            status_code=503,
            detail="AI analysis is not configured. Set OPENAI_API_KEY in backend/.env and restart the server.",
        )
    try:
        result = await run_analyze_for_bid(bid_id, organization_id=active_org_id)
    except Exception as e:
        log.exception("Analyze failed for bid %s", bid_id)
        err_msg = str(e)
        if "timeout" in err_msg.lower() or "timed out" in err_msg.lower():
            raise HTTPException(
                status_code=504,
                detail="Analysis timed out (takes 1–2 min). Please try again.",
            )
        raise HTTPException(status_code=500, detail=f"Analysis failed: {err_msg[:200]}")
    if "error" in result:
        raise HTTPException(status_code=404, detail=result["error"])
    try:
        user_id = str(current_user.id) if current_user.id else None
        if user_id:
            await create_notification(
                user_id,
                "Bid analysis completed",
                f"AI analysis and compliance check completed for bid {bid_id[:8]}…",
                notification_type="success",
                link=f"/bids/{bid_id}",
            )
    except Exception:
        pass
    await invalidate_dashboard_cache(active_org_id)
    return result


@router.get("/{bid_id}/analysis")
async def get_bid_analysis(
    bid_id: str,
    current_user: User = Depends(current_active_user),
    active_org_id: str = Depends(get_active_organization_id),
):
    """Get AI analysis for bid. Returns empty structure when not yet analyzed."""
    doc = await get_bid_doc(bid_id, organization_id=active_org_id)
    if not doc:
        raise HTTPException(status_code=404, detail="Bid not found")
    if not doc.get("ai_analysis"):
        return {"key_requirements": [], "summary": "", "message": "Run POST /bids/{id}/analyze first"}
    return doc["ai_analysis"]


@router.get("/{bid_id}/requirements")
async def get_bid_requirements(
    bid_id: str,
    current_user: User = Depends(current_active_user),
    active_org_id: str = Depends(get_active_organization_id),
):
    """Get extracted requirements from analysis."""
    doc = await get_bid_doc(bid_id, organization_id=active_org_id)
    if not doc:
        raise HTTPException(status_code=404, detail="Bid not found")
    if not doc.get("ai_analysis"):
        return {"key_requirements": [], "message": "Run POST /bids/{id}/analyze first"}
    return {"key_requirements": doc["ai_analysis"].get("key_requirements", [])}


@router.get("/{bid_id}/document-readiness")
async def get_bid_document_readiness(
    bid_id: str,
    current_user: User = Depends(current_active_user),
    active_org_id: str = Depends(get_active_organization_id),
):
    """
    Compare AI analysis + compliance + tender text signals to tender vault uploads.
    Indicative only—not a legal checklist.
    """
    doc = await get_bid_doc(bid_id, organization_id=active_org_id)
    if not doc:
        raise HTTPException(status_code=404, detail="Bid not found")
    uid = str(current_user.id) if current_user.id else ""
    vault_rows = await vault_svc.list_vault_documents(uid, active_org_id)
    payload = compute_document_readiness(doc, vault_rows)
    return {"data": payload}


@router.get("/{bid_id}/compliance-checklist")
async def get_compliance_checklist(
    bid_id: str,
    current_user: User = Depends(current_active_user),
    active_org_id: str = Depends(get_active_organization_id),
):
    """Get compliance status and checklist (per doc)."""
    doc = await get_bid_doc(bid_id, organization_id=active_org_id)
    if not doc:
        raise HTTPException(status_code=404, detail="Bid not found")
    comp = doc.get("compliance", {}) or {}
    return {
        "status": comp.get("status", "NOT_CHECKED"),
        "eligibility_notes": comp.get("eligibility_notes", []),
        "deviations": comp.get("deviations", []),
    }


@router.get("/{bid_id}/export-docx")
async def export_bid_docx(
    bid_id: str,
    current_user: User = Depends(current_active_user),
    active_org_id: str = Depends(get_active_organization_id),
):
    """Export bid + analysis as DOCX (Phase 3 Writer Agent)."""
    try:
        doc = await get_bid_doc(bid_id, organization_id=active_org_id)
        if not doc:
            raise HTTPException(status_code=404, detail="Bid not found")
        bid = {k: v for k, v in doc.items() if k not in ("_id", "ai_analysis", "compliance")}
        analysis = doc.get("ai_analysis") or {}
        compliance = doc.get("compliance") or {}
        content = generate_bid_docx(bid, analysis, compliance)
        if not content:
            raise HTTPException(
                status_code=500,
                detail="DOCX generation failed. Ensure python-docx is installed: pip install python-docx",
            )
        filename = f"bid_{bid_id[:8]}.docx"
        return Response(content=content, media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document", headers={"Content-Disposition": f'attachment; filename="{filename}"'})
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"DOCX export error: {str(e)}")


@router.get("/{bid_id}/export-pdf")
async def export_bid_pdf(
    bid_id: str,
    current_user: User = Depends(current_active_user),
    active_org_id: str = Depends(get_active_organization_id),
):
    """Export bid + analysis as PDF (Phase 3 Writer Agent)."""
    try:
        doc = await get_bid_doc(bid_id, organization_id=active_org_id)
        if not doc:
            raise HTTPException(status_code=404, detail="Bid not found")
        bid = {k: v for k, v in doc.items() if k not in ("_id", "ai_analysis", "compliance")}
        bid.setdefault("id", bid_id)
        analysis = doc.get("ai_analysis") or {}
        compliance = doc.get("compliance") or {}
        content = generate_bid_pdf(bid, analysis, compliance)
        if not content:
            raise HTTPException(
                status_code=500,
                detail="PDF generation failed. Ensure reportlab is installed: pip install reportlab",
            )
        filename = f"bid_{bid_id[:8]}.pdf"
        return Response(content=content, media_type="application/pdf", headers={"Content-Disposition": f'attachment; filename="{filename}"'})
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"PDF export error: {str(e)}")


@router.get("/{bid_id}/responses")
async def get_bid_responses(
    bid_id: str,
    current_user: User = Depends(current_active_user),
    active_org_id: str = Depends(get_active_organization_id),
):
    """List responses for this bid (Phase 4)."""
    bid = await get_bid_by_id(bid_id, organization_id=active_org_id)
    if not bid:
        raise HTTPException(status_code=404, detail="Bid not found")
    return await list_responses_for_bid(bid_id, organization_id=active_org_id)


class CreateResponseBody(BaseModel):
    status: Optional[str] = "draft"
    notes: Optional[str] = ""
    vault_document_ids: Optional[List[str]] = None


@router.post("/{bid_id}/responses")
async def post_bid_response(
    bid_id: str,
    body: CreateResponseBody,
    current_user: User = Depends(current_active_user),
    active_org_id: str = Depends(get_active_organization_id),
):
    """Create a new response for this bid (Phase 4)."""
    bid = await get_bid_by_id(bid_id, organization_id=active_org_id)
    if not bid:
        raise HTTPException(status_code=404, detail="Bid not found")
    try:
        user_id = str(current_user.id) if current_user.id else None
        r = await svc_create_response(
            bid_id,
            user_id or "",
            active_org_id,
            body.model_dump(),
        )
        # Notifications are best-effort – do not break response creation if they fail
        try:
            if user_id:
                await create_notification(
                    user_id,
                    "Bid response created",
                    f"Response for bid {bid_id[:8]}… has been created.",
                    notification_type="info",
                    link=f"/bids/{bid_id}",
                    send_email=False,
                )
        except Exception:
            # Log inside notification service; ignore errors here
            pass
        return {"data": r}
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))


class BidDecisionResponse(BaseModel):
    label: str
    score: int
    reasons: List[str]


@router.post("/{bid_id}/decision", response_model=Dict[str, Any])
async def decide_bid(
    request: Request,
    bid_id: str,
    current_user: User = Depends(current_active_user),
    active_org_id: str = Depends(get_active_organization_id),
):
    """Run Go/No-Go decision agent for this bid. Rate-limited to protect AI billing."""
    client = request.client.host if request.client else "unknown"
    if not check_ai_rate_limit(client, "decision"):
        raise HTTPException(status_code=429, detail="Too many decision requests. Try again in a minute.")
    try:
        result = await run_decision_for_bid(bid_id, organization_id=active_org_id)
    except Exception as e:
        import logging
        logging.getLogger(__name__).exception("Decision failed for bid %s", bid_id)
        raise HTTPException(status_code=500, detail=f"Decision failed: {str(e)[:200]}")
    try:
        user_id = str(current_user.id) if current_user.id else None
        if user_id:
            decision = result.get("decision", {})
            label = decision.get("label", "Unknown")
            await create_notification(
                user_id,
                "Go/No-Go decision ready",
                f"Decision for bid {bid_id[:8]}…: {label}",
                notification_type="success",
                link=f"/bids/{bid_id}",
            )
    except Exception:
        pass
    if "error" in result:
        raise HTTPException(status_code=404, detail=result["error"])
    return result


@router.get("/{bid_id}/decision", response_model=Dict[str, Any])
async def get_bid_decision_api(
    bid_id: str,
    current_user: User = Depends(current_active_user),
    active_org_id: str = Depends(get_active_organization_id),
):
    """
    Get stored Go/No-Go decision for a bid, if any. Returns null decision when not yet evaluated.
    """
    bid = await get_bid_by_id(bid_id, organization_id=active_org_id)
    if not bid:
        raise HTTPException(status_code=404, detail="Bid not found")
    result = await get_decision_for_bid(bid_id, organization_id=active_org_id)
    if not result:
        return {"bid_id": bid_id, "decision": None}
    return result


@router.get("/{bid_id}/export-excel")
async def export_bid_excel(
    bid_id: str,
    current_user: User = Depends(current_active_user),
    active_org_id: str = Depends(get_active_organization_id),
):
    """Export bid compliance sheet as Excel (Phase 4)."""
    try:
        doc = await get_bid_doc(bid_id, organization_id=active_org_id)
        if not doc:
            raise HTTPException(status_code=404, detail="Bid not found")
        bid = {k: v for k, v in doc.items() if k not in ("_id", "ai_analysis", "compliance")}
        analysis = doc.get("ai_analysis") or {}
        compliance = doc.get("compliance") or {}
        content = generate_compliance_excel(bid, analysis, compliance)
        if not content:
            raise HTTPException(
                status_code=500,
                detail="Excel generation failed. Ensure openpyxl is installed: pip install openpyxl",
            )
        filename = f"compliance_{bid_id[:8]}.xlsx"
        return Response(content=content, media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", headers={"Content-Disposition": f'attachment; filename="{filename}"'})
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Excel export error: {str(e)}")


@router.get("/{bid_id}/vendor-pack")
async def export_vendor_pack(
    bid_id: str,
    current_user: User = Depends(current_active_user),
    active_org_id: str = Depends(get_active_organization_id),
):
    """One-click vendor pack: ZIP with Word + Excel (all details). Full automation for vendor."""
    import zipfile
    doc = await get_bid_doc(bid_id, organization_id=active_org_id)
    if not doc:
        raise HTTPException(status_code=404, detail="Bid not found")
    bid = {k: v for k, v in doc.items() if k not in ("_id", "ai_analysis", "compliance")}
    analysis = doc.get("ai_analysis") or {}
    compliance = doc.get("compliance") or {}
    docx_bytes = generate_bid_docx(bid, analysis, compliance)
    xlsx_bytes = generate_compliance_excel(bid, analysis, compliance)
    if not docx_bytes or not xlsx_bytes:
        raise HTTPException(status_code=500, detail="Could not generate documents")
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        zf.writestr(f"bid_pack_{bid_id[:8]}.docx", docx_bytes)
        zf.writestr(f"bid_compliance_{bid_id[:8]}.xlsx", xlsx_bytes)
    buf.seek(0)
    return Response(
        content=buf.getvalue(),
        media_type="application/zip",
        headers={"Content-Disposition": f'attachment; filename="vendor_pack_{bid_id[:8]}.zip"'},
    )
