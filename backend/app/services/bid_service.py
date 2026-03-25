"""Bid service – store raw bids in MongoDB, fetch from GeM, run agents, PDF download."""

import asyncio
import logging
import re
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

from bson import ObjectId  # type: ignore
from app.database import MongoDB, Collections
from app.agents.gem_crew import run_scraper_agent, run_analyzer_agent, run_compliance_agent
from app.agents.bid_decision_agent import run_bid_decision_agent
from app.config import settings
from app.services.pdf_service import download_pdf, download_and_enrich_pdf

logger = logging.getLogger(__name__)


def _get_pdf_url(bid: Dict[str, Any]) -> Optional[str]:
    """Extract PDF/document URL from bid."""
    return (
        bid.get("source_url") or bid.get("url") or bid.get("link")
        or bid.get("pdfUrl") or bid.get("document_url") or bid.get("tender_document_url")
    )


def _bid_unique_id(b: Dict[str, Any]) -> str:
    """Unique identifier for deduplication (GeM bid id)."""
    return str(b.get("id") or b.get("bid_id") or b.get("tender_id") or b.get("bidId") or "")


async def _compute_pdf_fields_for_bid(doc: Dict[str, Any], bid_id: str) -> Dict[str, Any]:
    """Download/enrich one bid PDF; returns fields to merge into the stored document."""
    out: Dict[str, Any] = {}
    pdf_url = _get_pdf_url(doc)
    if not pdf_url or "gem.gov" not in pdf_url.lower():
        return out
    try:
        enriched = await download_and_enrich_pdf(pdf_url, bid_id[:50])
        linked_text_cap = max(
            200_000,
            min(int(getattr(settings, "GEM_PDF_MAX_LINKED_TEXT_TOTAL", 450_000)), 600_000),
        )
        snippet_cap = max(10_000, min(int(getattr(settings, "GEM_PDF_PER_LINK_SNIPPET_CHARS", 90_000)), 150_000))
        if enriched.get("stored_path"):
            out["pdf_stored_path"] = enriched["stored_path"]
        if enriched.get("pdf_text"):
            out["pdf_extracted_text"] = enriched["pdf_text"][:200000]
        if enriched.get("linked_document_text"):
            out["linked_document_text"] = enriched["linked_document_text"][:linked_text_cap]
        if enriched.get("linked_document_urls"):
            out["linked_document_urls"] = enriched["linked_document_urls"]
        if enriched.get("linked_documents"):
            trimmed_ld: List[Dict[str, Any]] = []
            for row in (enriched.get("linked_documents") or [])[:100]:
                r = dict(row)
                if r.get("text"):
                    r["text"] = r["text"][:snippet_cap]
                trimmed_ld.append(r)
            out["linked_documents"] = trimmed_ld
    except Exception as e:
        logger.debug("PDF download/enrich skipped for %s: %s", bid_id, e)
        try:
            stored = await download_pdf(pdf_url, bid_id[:50])
            if stored:
                out["pdf_stored_path"] = stored
        except Exception as e2:
            logger.debug("PDF download fallback failed for %s: %s", bid_id, e2)
    return out


def _dedupe_org_ids(organization_ids_to_tag: Optional[List[str]]) -> Optional[List[str]]:
    """Return deduped non-empty list, or None when tagging should be skipped (legacy global pool)."""
    if not organization_ids_to_tag:
        return None
    out = list(dict.fromkeys(str(x).strip() for x in organization_ids_to_tag if x and str(x).strip()))
    return out or None


async def store_raw_bids(
    bids: List[Dict[str, Any]],
    keyword: str = "",
    download_pdfs: bool = True,
    skip_existing: bool = True,
    organization_ids_to_tag: Optional[List[str]] = None,
) -> List[ObjectId]:
    """
    Store raw bids in MongoDB. Upsert by bid_id – skip/update existing, insert new.
    PDF download+enrich runs in parallel (bounded by GEM_FETCH_PDF_CONCURRENCY).
    When organization_ids_to_tag is set, bids are visible to those orgs (multi-tenant workspace).
    Returns list of _ids (inserted or updated).
    """
    if not bids:
        return []
    tags = _dedupe_org_ids(organization_ids_to_tag)
    coll = MongoDB.get_collection(Collections.RAW_BIDS)
    rows: List[tuple] = []
    for b in bids:
        doc = dict(b)
        if "_id" in doc:
            doc.pop("_id")
        bid_id = _bid_unique_id(doc)
        if not bid_id:
            continue
        doc["keyword_searched"] = keyword
        doc["scraped_at"] = datetime.now(timezone.utc)
        doc["source"] = "gem_bidplus"
        rows.append((doc, bid_id))

    pdf_by_bid: Dict[str, Dict[str, Any]] = {}
    if download_pdfs and rows:
        conc = max(1, min(int(settings.GEM_FETCH_PDF_CONCURRENCY or 5), 12))
        sem = asyncio.Semaphore(conc)

        async def _enrich_one(pair: tuple) -> tuple:
            doc, bid_id = pair
            async with sem:
                fields = await _compute_pdf_fields_for_bid(doc, bid_id)
            return bid_id, fields

        for outcome in await asyncio.gather(*(_enrich_one(p) for p in rows), return_exceptions=True):
            if isinstance(outcome, Exception):
                logger.debug("PDF batch enrich error: %s", outcome)
                continue
            bid_id, fields = outcome
            if fields:
                pdf_by_bid[bid_id] = fields

    ids: List[ObjectId] = []
    for doc, bid_id in rows:
        extra = pdf_by_bid.get(bid_id)
        if extra:
            doc.update(extra)

        if skip_existing:
            existing = await coll.find_one({"$or": [{"id": bid_id}, {"bid_id": bid_id}, {"tender_id": bid_id}]})
            if existing:
                to_set = {
                    k: v
                    for k, v in doc.items()
                    if k not in ("ai_analysis", "compliance", "analyzed_at", "organization_ids")
                }
                if existing.get("ai_analysis"):
                    to_set["ai_analysis"] = existing["ai_analysis"]
                if existing.get("compliance"):
                    to_set["compliance"] = existing["compliance"]
                if existing.get("analyzed_at"):
                    to_set["analyzed_at"] = existing["analyzed_at"]
                update_spec: Dict[str, Any] = {"$set": to_set}
                if tags:
                    update_spec["$addToSet"] = {"organization_ids": {"$each": tags}}
                await coll.update_one({"_id": existing["_id"]}, update_spec)
                ids.append(existing["_id"])
                continue

        if tags:
            doc["organization_ids"] = list(tags)
        r = await coll.insert_one(doc)
        ids.append(r.inserted_id)
    return ids


async def fetch_and_store_bids(
    keyword: str = "",
    max_pages: int = 3,
    organization_ids_to_tag: Optional[List[str]] = None,
) -> Dict[str, Any]:
    """
    Fetch bids from GeM, store in MongoDB, optionally run analyzer.
    Returns summary.
    """
    logger.info("Fetching bids from GeM (keyword=%r, max_pages=%d)", keyword, max_pages)
    bids = await asyncio.to_thread(run_scraper_agent, keyword, max_pages)
    if not bids:
        logger.warning("GeM scraper returned 0 bids for keyword=%r", keyword)
    inserted_ids = await store_raw_bids(
        bids,
        keyword=keyword,
        download_pdfs=settings.GEM_FETCH_DOWNLOAD_PDFS,
        organization_ids_to_tag=organization_ids_to_tag,
    )
    stored = len(inserted_ids)

    # Best-effort: index new bids in Qdrant (parallel, bounded)
    try:
        from app.services.vector_service import upsert_bid_embedding

        coll = MongoDB.get_collection(Collections.RAW_BIDS)
        vconc = max(1, min(int(settings.GEM_VECTOR_INDEX_CONCURRENCY or 3), 8))
        vsem = asyncio.Semaphore(vconc)

        async def _index_one(oid: ObjectId) -> None:
            async with vsem:
                doc = await coll.find_one({"_id": oid})
                if doc:
                    await asyncio.to_thread(upsert_bid_embedding, str(oid), doc)

        await asyncio.gather(*(_index_one(oid) for oid in inserted_ids), return_exceptions=True)
    except Exception as e:
        logger.debug("Vector indexing skipped: %s", e)

    bid_numbers = [_bid_unique_id(b) for b in bids if _bid_unique_id(b)]
    analyzed = 0
    stored_bid_ids = [str(oid) for oid in inserted_ids]
    return {
        "keyword": keyword,
        "fetched": len(bids),
        "stored": stored,
        "analyzed": analyzed,
        "bid_numbers": bid_numbers[:20],
        "stored_bid_ids": stored_bid_ids,
    }


def _normalize_bid(doc: Dict[str, Any]) -> Dict[str, Any]:
    """Map GeM fields to frontend-expected names. Include vendor-relevant and eligibility preview."""
    d = dict(doc)
    d["_id"] = str(d.get("_id", ""))
    d["bid_id"] = d.get("bid_id") or d.get("id") or d.get("tender_id") or d.get("bidId")
    d["title"] = d.get("title") or d.get("bid_title") or d.get("tender_title") or d.get("tenderTitle", "")
    d["value"] = d.get("value") or d.get("bid_value") or d.get("estimated_value") or d.get("bidValue")
    d["end_date"] = d.get("end_date") or d.get("deadline") or d.get("last_date") or d.get("bidEndDate")
    d["start_date"] = d.get("start_date") or d.get("bid_start_date") or d.get("startDate")
    d["source_url"] = d.get("source_url") or d.get("url") or d.get("link") or d.get("bidUrl")
    d["status"] = d.get("status") or "Open"
    d["buyer_dept"] = d.get("buyer_dept") or d.get("buyer_department")
    d["buyer_ministry"] = d.get("buyer_ministry") or d.get("buyer_ministry_name")
    d["category"] = d.get("category") or d.get("bid_category") or d.get("product_category")
    d["quantity"] = d.get("quantity") or d.get("total_quantity") or d.get("bid_quantity")
    compliance = doc.get("compliance") or {}
    analysis = doc.get("ai_analysis") or {}
    d["compliance_status"] = compliance.get("status") or None
    has_analysis = bool(analysis)
    has_reviewed = bool(doc.get("analysis_reviewed_at"))
    if has_reviewed:
        d["analysis_status"] = "Reviewed"
    elif has_analysis:
        d["analysis_status"] = "Analyzed"
    elif doc.get("pdf_extracted_text") or doc.get("_has_pdf_text"):
        d["analysis_status"] = "PDF Extracted"
    else:
        d["analysis_status"] = "New"
    elig_notes = compliance.get("eligibility_notes") or []
    if elig_notes:
        first = elig_notes[0] if isinstance(elig_notes[0], str) else str(elig_notes[0])
        d["eligibility_preview"] = (first[:120] + "…") if len(first) > 120 else first
    else:
        d["eligibility_preview"] = "—" if (compliance or analysis) else None
    reqs = analysis.get("key_requirements") or []
    first_req = str(reqs[0]) if reqs and reqs[0] else None
    d["requirements_preview"] = (first_req[:80] + "…") if (first_req and len(first_req) > 80) else first_req
    if doc.get("pdf_extracted_text") is not None:
        d["pdf_extracted_text"] = doc["pdf_extracted_text"]
    if doc.get("linked_document_urls") is not None:
        d["linked_document_urls"] = doc["linked_document_urls"]
    if doc.get("linked_document_text") is not None:
        d["linked_document_text"] = doc["linked_document_text"]
    if doc.get("linked_documents") is not None:
        d["linked_documents"] = doc["linked_documents"]
    if doc.get("analysis_reviewed_at") is not None:
        v = doc["analysis_reviewed_at"]
        d["analysis_reviewed_at"] = v.isoformat() if hasattr(v, "isoformat") else v
    d.pop("_has_pdf_text", None)
    return d


async def set_analysis_reviewed(bid_id: str, organization_id: Optional[str] = None) -> bool:
    """Mark bid's analysis as reviewed — updates compliance.status and sets timestamp."""
    doc = await _get_bid_doc(bid_id)
    if not doc:
        return False
    if organization_id and not _bid_visible_to_org(doc, organization_id):
        return False
    coll = MongoDB.get_collection(Collections.RAW_BIDS)
    now = datetime.now(timezone.utc)
    result = await coll.update_one(
        {"_id": doc["_id"]},
        {"$set": {
            "analysis_reviewed_at": now,
            "compliance.status": "REVIEWED",
            "status": "Reviewed",
        }},
    )
    return result.modified_count > 0


def _list_bids_match(keyword: Optional[str], organization_id: Optional[str] = None) -> Dict[str, Any]:
    parts: List[Dict[str, Any]] = []
    if organization_id and str(organization_id).strip():
        parts.append({"organization_ids": str(organization_id).strip()})
    if keyword and keyword.strip():
        safe_kw = re.escape(keyword.strip())
        parts.append({
            "$or": [
                {"keyword_searched": {"$regex": safe_kw, "$options": "i"}},
                {"title": {"$regex": safe_kw, "$options": "i"}},
                {"bid_title": {"$regex": safe_kw, "$options": "i"}},
                {"tender_title": {"$regex": safe_kw, "$options": "i"}},
            ]
        })
    if not parts:
        return {}
    if len(parts) == 1:
        return parts[0]
    return {"$and": parts}


async def list_bids(
    keyword: Optional[str] = None,
    limit: int = 50,
    organization_id: Optional[str] = None,
) -> List[Dict[str, Any]]:
    """List bids from MongoDB. Lean payload: excludes large text blobs (PDF/linked doc bodies)."""
    coll = MongoDB.get_collection(Collections.RAW_BIDS)
    q = _list_bids_match(keyword, organization_id=organization_id)
    limit = max(1, min(limit, 200))
    pipeline: List[Dict[str, Any]] = [
        {"$match": q},
        {"$sort": {"scraped_at": -1}},
        {"$limit": limit},
        {
            "$addFields": {
                "_has_pdf_text": {
                    "$gt": [
                        {
                            "$strLenCP": {
                                "$convert": {
                                    "input": "$pdf_extracted_text",
                                    "to": "string",
                                    "onError": "",
                                    "onNull": "",
                                }
                            }
                        },
                        0,
                    ]
                }
            }
        },
        {
            "$project": {
                "pdf_extracted_text": 0,
                "linked_document_text": 0,
                "linked_documents": 0,
            }
        },
    ]
    results = []
    async for doc in coll.aggregate(pipeline):
        results.append(_normalize_bid(doc))
    return results


CRAWL_CONFIG_LEGACY_ID = "default"


def _crawl_config_doc_id(organization_id: str) -> str:
    return f"org:{organization_id}"


async def ensure_raw_bids_indexes() -> None:
    """Create indexes for list/sort queries (idempotent)."""
    try:
        coll = MongoDB.get_collection(Collections.RAW_BIDS)
        await coll.create_index([("scraped_at", -1)])
        await coll.create_index([("keyword_searched", 1), ("scraped_at", -1)])
        await coll.create_index("keyword_searched")
        await coll.create_index("organization_ids")
    except Exception as e:
        logger.debug("ensure_raw_bids_indexes: %s", e)


async def get_crawl_config(organization_id: str) -> Dict[str, Any]:
    """Get crawl config (keywords for scheduled scrape) for one organization."""
    coll = MongoDB.get_collection("crawl_config")
    doc_id = _crawl_config_doc_id(organization_id)
    doc = await coll.find_one({"_id": doc_id})
    if doc:
        return {"keywords": doc.get("keywords", []), "max_pages": doc.get("max_pages", 3)}
    legacy = await coll.find_one({"_id": CRAWL_CONFIG_LEGACY_ID})
    if legacy:
        return {"keywords": legacy.get("keywords", []), "max_pages": legacy.get("max_pages", 3)}
    return {"keywords": ["laptop", "computer", "UPS", "AC"], "max_pages": 3}


async def update_crawl_config(keywords: List[str], max_pages: int = 3, organization_id: Optional[str] = None) -> None:
    """Update crawl config for scheduled scrape (per organization)."""
    coll = MongoDB.get_collection("crawl_config")
    doc_id = _crawl_config_doc_id(organization_id) if organization_id else CRAWL_CONFIG_LEGACY_ID
    await coll.update_one(
        {"_id": doc_id},
        {"$set": {"keywords": keywords, "max_pages": max_pages, "updated_at": datetime.now(timezone.utc)}},
        upsert=True,
    )


async def trigger_crawl(
    user_id: Optional[str] = None,
    organization_ids_to_tag: Optional[List[str]] = None,
) -> Optional[str]:
    """Trigger scheduled crawl task now. Returns Celery task_id or None if Celery unavailable.
    If user_id is provided (e.g. from crawl-now), that user gets a notification when crawl completes."""
    try:
        from app.tasks.scrape_tasks import scrape_gem_scheduled

        result = scrape_gem_scheduled.delay(user_id, organization_ids_to_tag=organization_ids_to_tag)
        return str(result.id)
    except Exception as e:
        logger.warning(f"Could not trigger Celery crawl: {e}")
        return None


async def get_bid_doc(bid_id: str, organization_id: Optional[str] = None) -> Optional[Dict[str, Any]]:
    """Get raw bid document by MongoDB _id or GeM bid_id. For internal/API use."""
    doc = await _get_bid_doc(bid_id)
    if not doc:
        return None
    if organization_id and not _bid_visible_to_org(doc, organization_id):
        return None
    return doc


def _bid_visible_to_org(doc: Dict[str, Any], organization_id: str) -> bool:
    ids = doc.get("organization_ids")
    if not ids or not isinstance(ids, list):
        return False
    return str(organization_id).strip() in {str(x) for x in ids}


async def get_bid_by_id(bid_id: str, organization_id: Optional[str] = None) -> Optional[Dict[str, Any]]:
    """Get single bid by MongoDB _id or GeM bid_id. When organization_id is set, enforce workspace scope."""
    doc = await _get_bid_doc(bid_id)
    if not doc:
        return None
    if organization_id and not _bid_visible_to_org(doc, organization_id):
        return None
    return _normalize_bid(doc)


async def run_analyze_for_bid(bid_id: str, organization_id: Optional[str] = None) -> Dict[str, Any]:
    """Run Analyzer + Compliance agents for a bid. Returns analysis + compliance."""
    doc = await get_bid_doc(bid_id, organization_id=organization_id)
    if not doc:
        return {"error": "Bid not found"}
    bid = {k: v for k, v in doc.items() if k != "_id"}
    analysis = await asyncio.to_thread(
        run_analyzer_agent, bid, settings.OPENAI_API_KEY, settings.OPENAI_ORG_ID
    )
    compliance = await asyncio.to_thread(
        run_compliance_agent, bid, analysis, settings.OPENAI_API_KEY, settings.OPENAI_ORG_ID
    )
    coll = MongoDB.get_collection(Collections.RAW_BIDS)
    await coll.update_one(
        {"_id": doc["_id"]},
        {"$set": {
            "ai_analysis": analysis,
            "compliance": compliance,
            "analyzed_at": datetime.now(timezone.utc),
            "status": "Analyzed",
        }},
    )
    return {"analysis": analysis, "compliance": compliance}


async def _get_bid_doc(bid_id: str) -> Optional[Dict[str, Any]]:
    """Fetch raw bid doc by MongoDB _id or GeM bid_id."""
    if not bid_id or not str(bid_id).strip():
        return None
    coll = MongoDB.get_collection(Collections.RAW_BIDS)
    # Try MongoDB ObjectId first (24-char hex)
    try:
        if len(bid_id) == 24 and all(c in "0123456789abcdefABCDEF" for c in bid_id):
            oid = ObjectId(bid_id)
            doc = await coll.find_one({"_id": oid})
            if doc:
                return doc
    except Exception:
        pass
    # Fallback: lookup by GeM bid_id / id / tender_id
    doc = await coll.find_one({"$or": [
        {"bid_id": bid_id},
        {"id": bid_id},
        {"tender_id": bid_id},
    ]})
    return doc


async def run_decision_for_bid(bid_id: str, organization_id: Optional[str] = None) -> Dict[str, Any]:
    """
    Run bid decision agent for a bid and store result on the bid document.
    Returns {"bid_id": ..., "decision": {...}} or {"error": "..."}.
    """
    doc = await get_bid_doc(bid_id, organization_id=organization_id)
    if not doc:
        return {"error": "Bid not found"}

    bid = {k: v for k, v in doc.items() if k != "_id"}
    analysis = doc.get("ai_analysis") or {}
    compliance = doc.get("compliance") or {}

    # If analysis/compliance missing, try to populate them first
    if not analysis or not compliance:
        try:
            res = await run_analyze_for_bid(bid_id, organization_id=organization_id)
            analysis = res.get("analysis") or {}
            compliance = res.get("compliance") or {}
            doc = await get_bid_doc(bid_id, organization_id=organization_id) or doc
        except Exception as e:
            logger.warning("Could not run analysis before decision: %s", e)

    decision = await run_bid_decision_agent(
        bid,
        analysis,
        compliance,
        settings.OPENAI_API_KEY or None,
        settings.OPENAI_ORG_ID or None,
    )

    coll = MongoDB.get_collection(Collections.RAW_BIDS)
    await coll.update_one(
        {"_id": doc["_id"]},
        {"$set": {"decision": decision, "decision_at": datetime.now(timezone.utc)}},
    )

    return {"bid_id": bid_id, "decision": decision}


async def get_decision_for_bid(bid_id: str, organization_id: Optional[str] = None) -> Optional[Dict[str, Any]]:
    """Get stored decision for a bid, if any."""
    doc = await get_bid_doc(bid_id, organization_id=organization_id)
    if not doc:
        return None
    decision = doc.get("decision")
    if not decision:
        return None
    return {"bid_id": bid_id, "decision": decision}


async def get_top_recommended_bids(
    limit: int = 3,
    days: int = 7,
    organization_id: Optional[str] = None,
) -> List[Dict[str, Any]]:
    """
    Get top-N recommended bids (GO/No-Go) based on decision.score, limited to recent bids.
    """
    coll = MongoDB.get_collection(Collections.RAW_BIDS)
    q: Dict[str, Any] = {
        "decision.score": {"$exists": True},
    }
    if organization_id and str(organization_id).strip():
        q["organization_ids"] = str(organization_id).strip()
    if days > 0:
        q["scraped_at"] = {"$gte": datetime.now(timezone.utc) - timedelta(days=days)}

    pipeline: List[Dict[str, Any]] = [
        {"$match": q},
        {"$sort": {"decision.score": -1, "scraped_at": -1}},
        {"$limit": limit},
        {
            "$addFields": {
                "_has_pdf_text": {
                    "$gt": [
                        {
                            "$strLenCP": {
                                "$convert": {
                                    "input": "$pdf_extracted_text",
                                    "to": "string",
                                    "onError": "",
                                    "onNull": "",
                                }
                            }
                        },
                        0,
                    ]
                }
            }
        },
        {
            "$project": {
                "pdf_extracted_text": 0,
                "linked_document_text": 0,
                "linked_documents": 0,
            }
        },
    ]
    results: List[Dict[str, Any]] = []
    async for doc in coll.aggregate(pipeline):
        bid_summary = _normalize_bid(doc)
        decision = doc.get("decision") or {}
        results.append(
            {
                "bid": bid_summary,
                "decision": decision,
            }
        )
    return results
