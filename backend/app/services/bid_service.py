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


async def store_raw_bids(bids: List[Dict[str, Any]], keyword: str = "", download_pdfs: bool = True, skip_existing: bool = True) -> List[ObjectId]:
    """
    Store raw bids in MongoDB. Upsert by bid_id – skip/update existing, insert new.
    Returns list of _ids (inserted or updated).
    """
    if not bids:
        return []
    coll = MongoDB.get_collection(Collections.RAW_BIDS)
    ids = []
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
        if download_pdfs:
            pdf_url = _get_pdf_url(doc)
            if pdf_url and "gem.gov" in pdf_url.lower():
                try:
                    enriched = await download_and_enrich_pdf(pdf_url, bid_id[:50])
                    if enriched.get("stored_path"):
                        doc["pdf_stored_path"] = enriched["stored_path"]
                    if enriched.get("pdf_text"):
                        doc["pdf_extracted_text"] = enriched["pdf_text"][:200000]
                    if enriched.get("linked_document_text"):
                        doc["linked_document_text"] = enriched["linked_document_text"][:200000]
                    if enriched.get("linked_document_urls"):
                        doc["linked_document_urls"] = enriched["linked_document_urls"]
                    if enriched.get("linked_documents"):
                        doc["linked_documents"] = enriched["linked_documents"]
                except Exception as e:
                    logger.debug(f"PDF download/enrich skipped for {bid_id}: {e}")
                    try:
                        stored = await download_pdf(pdf_url, bid_id[:50])
                        if stored:
                            doc["pdf_stored_path"] = stored
                    except Exception as e2:
                        logger.debug(f"PDF download fallback failed for {bid_id}: {e2}")

        if skip_existing:
            existing = await coll.find_one({"$or": [{"id": bid_id}, {"bid_id": bid_id}, {"tender_id": bid_id}]})
            if existing:
                to_set = {k: v for k, v in doc.items() if k not in ("ai_analysis", "compliance", "analyzed_at")}
                if existing.get("ai_analysis"):
                    to_set["ai_analysis"] = existing["ai_analysis"]
                if existing.get("compliance"):
                    to_set["compliance"] = existing["compliance"]
                if existing.get("analyzed_at"):
                    to_set["analyzed_at"] = existing["analyzed_at"]
                await coll.update_one({"_id": existing["_id"]}, {"$set": to_set})
                ids.append(existing["_id"])
                continue

        r = await coll.insert_one(doc)
        ids.append(r.inserted_id)
    return ids


async def fetch_and_store_bids(keyword: str = "", max_pages: int = 3) -> Dict[str, Any]:
    """
    Fetch bids from GeM, store in MongoDB, optionally run analyzer.
    Returns summary.
    """
    logger.info("Fetching bids from GeM (keyword=%r, max_pages=%d)", keyword, max_pages)
    bids = await asyncio.to_thread(run_scraper_agent, keyword, max_pages)
    if not bids:
        logger.warning("GeM scraper returned 0 bids for keyword=%r", keyword)
    inserted_ids = await store_raw_bids(bids, keyword=keyword, download_pdfs=True)
    stored = len(inserted_ids)

    # Best-effort: index new bids in Qdrant for similarity search (sync call,
    # so we run it off the event loop to avoid blocking)
    try:
        from app.services.vector_service import upsert_bid_embedding
        coll = MongoDB.get_collection(Collections.RAW_BIDS)
        for oid in inserted_ids:
            doc = await coll.find_one({"_id": oid})
            if doc:
                await asyncio.to_thread(upsert_bid_embedding, str(oid), doc)
    except Exception as e:
        logger.debug("Vector indexing skipped: %s", e)

    bid_numbers = [_bid_unique_id(b) for b in bids if _bid_unique_id(b)]
    analyzed = 0
    return {
        "keyword": keyword,
        "fetched": len(bids),
        "stored": stored,
        "analyzed": analyzed,
        "bid_numbers": bid_numbers[:20],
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
    elif doc.get("pdf_extracted_text"):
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
    return d


async def set_analysis_reviewed(bid_id: str) -> bool:
    """Mark bid's analysis as reviewed — updates compliance.status and sets timestamp."""
    doc = await _get_bid_doc(bid_id)
    if not doc:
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


async def list_bids(keyword: Optional[str] = None, limit: int = 50) -> List[Dict[str, Any]]:
    """List bids from MongoDB. Filter by keyword (case-insensitive) or search in title if provided."""
    coll = MongoDB.get_collection(Collections.RAW_BIDS)
    q = {}
    if keyword and keyword.strip():
        safe_kw = re.escape(keyword.strip())
        q["$or"] = [
            {"keyword_searched": {"$regex": safe_kw, "$options": "i"}},
            {"title": {"$regex": safe_kw, "$options": "i"}},
            {"bid_title": {"$regex": safe_kw, "$options": "i"}},
            {"tender_title": {"$regex": safe_kw, "$options": "i"}},
        ]
    cursor = coll.find(q).sort("scraped_at", -1).limit(limit)
    results = []
    async for doc in cursor:
        results.append(_normalize_bid(doc))
    return results


CRAWL_CONFIG_ID = "default"


async def get_crawl_config() -> Dict[str, Any]:
    """Get crawl config (keywords for scheduled scrape)."""
    coll = MongoDB.get_collection("crawl_config")
    doc = await coll.find_one({"_id": CRAWL_CONFIG_ID})
    if doc:
        return {"keywords": doc.get("keywords", []), "max_pages": doc.get("max_pages", 3)}
    return {"keywords": ["laptop", "computer", "UPS", "AC"], "max_pages": 3}


async def update_crawl_config(keywords: List[str], max_pages: int = 3) -> None:
    """Update crawl config for scheduled scrape."""
    coll = MongoDB.get_collection("crawl_config")
    await coll.update_one(
        {"_id": CRAWL_CONFIG_ID},
        {"$set": {"keywords": keywords, "max_pages": max_pages, "updated_at": datetime.now(timezone.utc)}},
        upsert=True,
    )


async def trigger_crawl(user_id: Optional[str] = None) -> Optional[str]:
    """Trigger scheduled crawl task now. Returns Celery task_id or None if Celery unavailable.
    If user_id is provided (e.g. from crawl-now), that user gets a notification when crawl completes."""
    try:
        from app.tasks.scrape_tasks import scrape_gem_scheduled
        result = scrape_gem_scheduled.delay(user_id)
        return str(result.id)
    except Exception as e:
        logger.warning(f"Could not trigger Celery crawl: {e}")
        return None


async def get_bid_doc(bid_id: str) -> Optional[Dict[str, Any]]:
    """Get raw bid document by MongoDB _id or GeM bid_id. For internal/API use."""
    return await _get_bid_doc(bid_id)


async def get_bid_by_id(bid_id: str) -> Optional[Dict[str, Any]]:
    """Get single bid by MongoDB _id or GeM bid_id."""
    doc = await _get_bid_doc(bid_id)
    if not doc:
        return None
    return _normalize_bid(doc)


async def run_analyze_for_bid(bid_id: str) -> Dict[str, Any]:
    """Run Analyzer + Compliance agents for a bid. Returns analysis + compliance."""
    doc = await _get_bid_doc(bid_id)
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


async def run_decision_for_bid(bid_id: str) -> Dict[str, Any]:
    """
    Run bid decision agent for a bid and store result on the bid document.
    Returns {"bid_id": ..., "decision": {...}} or {"error": "..."}.
    """
    doc = await _get_bid_doc(bid_id)
    if not doc:
        return {"error": "Bid not found"}

    bid = {k: v for k, v in doc.items() if k != "_id"}
    analysis = doc.get("ai_analysis") or {}
    compliance = doc.get("compliance") or {}

    # If analysis/compliance missing, try to populate them first
    if not analysis or not compliance:
        try:
            res = await run_analyze_for_bid(bid_id)
            analysis = res.get("analysis") or {}
            compliance = res.get("compliance") or {}
            doc = await _get_bid_doc(bid_id) or doc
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


async def get_decision_for_bid(bid_id: str) -> Optional[Dict[str, Any]]:
    """Get stored decision for a bid, if any."""
    doc = await _get_bid_doc(bid_id)
    if not doc:
        return None
    decision = doc.get("decision")
    if not decision:
        return None
    return {"bid_id": bid_id, "decision": decision}


async def get_top_recommended_bids(limit: int = 3, days: int = 7) -> List[Dict[str, Any]]:
    """
    Get top-N recommended bids (GO/No-Go) based on decision.score, limited to recent bids.
    """
    coll = MongoDB.get_collection(Collections.RAW_BIDS)
    q: Dict[str, Any] = {
        "decision.score": {"$exists": True},
    }
    if days > 0:
        q["scraped_at"] = {"$gte": datetime.now(timezone.utc) - timedelta(days=days)}

    cursor = coll.find(q).sort([("decision.score", -1), ("scraped_at", -1)]).limit(limit)
    results: List[Dict[str, Any]] = []
    async for doc in cursor:
        bid_summary = _normalize_bid(doc)
        decision = doc.get("decision") or {}
        results.append(
            {
                "bid": bid_summary,
                "decision": decision,
            }
        )
    return results
