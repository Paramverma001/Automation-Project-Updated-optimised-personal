"""Bids API – search/fetch from GeM, list stored bids, crawl config, analyze, documents."""

from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse, Response
from pydantic import BaseModel
from bson import ObjectId

from app.services.gem_bidplus_client import fetch_gem_raw_debug
from app.services.bid_service import (
    fetch_and_store_bids,
    list_bids,
    get_crawl_config,
    update_crawl_config,
    trigger_crawl,
    get_bid_by_id,
    run_analyze_for_bid,
)
from app.database import MongoDB, Collections
from app.api.v1.auth import current_active_user
from app.models.user import User
from app.agents.writer_agent import generate_bid_docx, generate_compliance_excel
from app.services.storage_service import get_local_pdf_path, get_s3_presigned_url

router = APIRouter(prefix="/bids", tags=["Bids"])


class SearchRequest(BaseModel):
    keyword: str = ""
    max_pages: int = 3


class SearchResponse(BaseModel):
    keyword: str
    fetched: int
    stored: int
    analyzed: int


class CrawlConfigRequest(BaseModel):
    keywords: List[str] = ["laptop", "computer", "UPS", "AC"]
    max_pages: int = 3


@router.post("/search", response_model=SearchResponse)
async def search_bids(
    body: SearchRequest,
    current_user: User = Depends(current_active_user),
) -> Dict[str, Any]:
    """
    Live fetch from GeM for keyword, store in MongoDB. Fresh session per request = no expiry.
    For scalable flow: use scheduled crawl + GET /bids (search from MongoDB).
    """
    try:
        result = await fetch_and_store_bids(keyword=body.keyword, max_pages=body.max_pages)
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("", response_model=List[Dict[str, Any]])
async def get_bids(
    keyword: Optional[str] = None,
    limit: int = 50,
    current_user: User = Depends(current_active_user),
):
    """List stored bids from MongoDB (from scheduled crawl or live fetch)."""
    return await list_bids(keyword=keyword, limit=limit)


@router.get("/crawl-config", include_in_schema=True)
async def get_crawl_config_api(current_user: User = Depends(current_active_user)):
    """Get configured keywords for scheduled crawl (per doc Module 3)."""
    return await get_crawl_config()


@router.put("/crawl-config")
async def put_crawl_config_api(
    body: CrawlConfigRequest,
    current_user: User = Depends(current_active_user),
):
    """Update keywords for scheduled crawl. Celery runs hourly."""
    await update_crawl_config(keywords=body.keywords, max_pages=body.max_pages)
    return {"keywords": body.keywords, "max_pages": body.max_pages}


@router.get("/debug-gem")
async def debug_gem_response(
    keyword: str = "laptop",
    page: int = 1,
):
    """Debug: see raw GeM response when Fetched=0. No auth required for easy testing."""
    result = await fetch_gem_raw_debug(keyword=keyword, page_num=page)
    return result


@router.post("/crawl-now")
async def crawl_now_api(current_user: User = Depends(current_active_user)):
    """Trigger scheduled crawl immediately (runs in background)."""
    task_id = await trigger_crawl()
    return {"task_id": task_id, "message": "Crawl started. Check bids in a few minutes."}


@router.get("/{bid_id}")
async def get_bid(bid_id: str, current_user: User = Depends(current_active_user)):
    """Get single bid by ID."""
    bid = await get_bid_by_id(bid_id)
    if not bid:
        raise HTTPException(status_code=404, detail="Bid not found")
    return bid


@router.get("/{bid_id}/pdf-url")
async def get_bid_pdf_url(bid_id: str, current_user: User = Depends(current_active_user)):
    """Get PDF URL for bid. For S3: presigned URL. For local: API path."""
    bid = await get_bid_by_id(bid_id)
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
    # Local: return full API path
    base = "/api/v1"
    return {"url": f"{base}{path}" if path.startswith("/") else f"{base}/{path}"}


@router.post("/{bid_id}/analyze")
async def analyze_bid(bid_id: str, current_user: User = Depends(current_active_user)):
    """Run Analyzer + Compliance agents for this bid (per doc)."""
    result = await run_analyze_for_bid(bid_id)
    if "error" in result:
        raise HTTPException(status_code=404, detail=result["error"])
    return result


@router.get("/{bid_id}/analysis")
async def get_bid_analysis(bid_id: str, current_user: User = Depends(current_active_user)):
    """Get AI analysis for bid."""
    bid = await get_bid_by_id(bid_id)
    if not bid:
        raise HTTPException(status_code=404, detail="Bid not found")
    coll = MongoDB.get_collection(Collections.RAW_BIDS)
    try:
        doc = await coll.find_one({"_id": ObjectId(bid_id)})
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid bid ID")
    if not doc or not doc.get("ai_analysis"):
        raise HTTPException(status_code=404, detail="Analysis not found. Run POST /bids/{id}/analyze first.")
    return doc["ai_analysis"]


@router.get("/{bid_id}/requirements")
async def get_bid_requirements(bid_id: str, current_user: User = Depends(current_active_user)):
    """Get extracted requirements from analysis."""
    bid = await get_bid_by_id(bid_id)
    if not bid:
        raise HTTPException(status_code=404, detail="Bid not found")
    coll = MongoDB.get_collection(Collections.RAW_BIDS)
    try:
        doc = await coll.find_one({"_id": ObjectId(bid_id)})
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid bid ID")
    if not doc or not doc.get("ai_analysis"):
        return {"key_requirements": [], "message": "Run POST /bids/{id}/analyze first"}
    return {"key_requirements": doc["ai_analysis"].get("key_requirements", [])}


@router.get("/{bid_id}/compliance-checklist")
async def get_compliance_checklist(bid_id: str, current_user: User = Depends(current_active_user)):
    """Get compliance status and checklist (per doc)."""
    bid = await get_bid_by_id(bid_id)
    if not bid:
        raise HTTPException(status_code=404, detail="Bid not found")
    coll = MongoDB.get_collection(Collections.RAW_BIDS)
    try:
        doc = await coll.find_one({"_id": ObjectId(bid_id)})
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid bid ID")
    comp = doc.get("compliance", {}) if doc else {}
    return {
        "status": comp.get("status", "NOT_CHECKED"),
        "eligibility_notes": comp.get("eligibility_notes", []),
        "deviations": comp.get("deviations", []),
    }


@router.get("/{bid_id}/export-docx")
async def export_bid_docx(
    bid_id: str,
    current_user: User = Depends(current_active_user),
):
    """Export bid + analysis as DOCX (Phase 3 Writer Agent)."""
    try:
        coll = MongoDB.get_collection(Collections.RAW_BIDS)
        try:
            oid = ObjectId(bid_id)
        except Exception:
            raise HTTPException(status_code=400, detail="Invalid bid ID")
        doc = await coll.find_one({"_id": oid})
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


@router.get("/{bid_id}/export-excel")
async def export_bid_excel(
    bid_id: str,
    current_user: User = Depends(current_active_user),
):
    """Export bid compliance sheet as Excel (Phase 4)."""
    try:
        coll = MongoDB.get_collection(Collections.RAW_BIDS)
        try:
            oid = ObjectId(bid_id)
        except Exception:
            raise HTTPException(status_code=400, detail="Invalid bid ID")
        doc = await coll.find_one({"_id": oid})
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
