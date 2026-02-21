"""Bid service – store raw bids in MongoDB, fetch from GeM, run agents, PDF download."""

import asyncio
import logging
from datetime import datetime
from typing import Any, Dict, List, Optional

from bson import ObjectId  # type: ignore
from app.database import MongoDB, Collections
from app.agents.gem_crew import run_scraper_agent, run_analyzer_agent, run_compliance_agent
from app.config import settings
from app.services.pdf_service import download_pdf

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
        doc["scraped_at"] = datetime.utcnow()
        doc["source"] = "gem_bidplus"
        if download_pdfs:
            pdf_url = _get_pdf_url(doc)
            if pdf_url and "gem.gov" in pdf_url.lower():
                try:
                    stored = await download_pdf(pdf_url, bid_id[:50])
                    if stored:
                        doc["pdf_stored_path"] = stored
                except Exception as e:
                    logger.debug(f"PDF download skipped for {bid_id}: {e}")

        if skip_existing:
            existing = await coll.find_one({"$or": [{"id": bid_id}, {"bid_id": bid_id}, {"tender_id": bid_id}]})
            if existing:
                # Update with fresh data, preserve ai_analysis/compliance if already analyzed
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
    bids = await asyncio.to_thread(run_scraper_agent, keyword, max_pages)
    inserted_ids = await store_raw_bids(bids, keyword=keyword)
    stored = len(inserted_ids)

    analyzed = 0
    coll = MongoDB.get_collection(Collections.RAW_BIDS)
    if settings.OPENAI_API_KEY and bids:
        for i, bid in enumerate(bids[:5]):
            if i >= len(inserted_ids):
                break
            try:
                analysis = await asyncio.to_thread(run_analyzer_agent, bid, settings.OPENAI_API_KEY, settings.OPENAI_ORG_ID)
                compliance = await asyncio.to_thread(run_compliance_agent, bid, analysis, settings.OPENAI_API_KEY, settings.OPENAI_ORG_ID)
                await coll.update_one(
                    {"_id": inserted_ids[i]},
                    {"$set": {"ai_analysis": analysis, "compliance": compliance, "analyzed_at": datetime.utcnow()}},
                )
                analyzed += 1
            except Exception as e:
                logger.warning(f"Analyzer failed for bid: {e}")

    return {
        "keyword": keyword,
        "fetched": len(bids),
        "stored": stored,
        "analyzed": analyzed,
    }


def _normalize_bid(doc: Dict[str, Any]) -> Dict[str, Any]:
    """Map GeM fields to frontend-expected names."""
    d = dict(doc)
    d["_id"] = str(d.get("_id", ""))
    d["bid_id"] = d.get("bid_id") or d.get("id") or d.get("tender_id") or d.get("bidId")
    d["title"] = d.get("title") or d.get("bid_title") or d.get("tender_title") or d.get("tenderTitle", "")
    d["value"] = d.get("value") or d.get("bid_value") or d.get("estimated_value") or d.get("bidValue")
    d["end_date"] = d.get("end_date") or d.get("deadline") or d.get("last_date") or d.get("bidEndDate")
    d["source_url"] = d.get("source_url") or d.get("url") or d.get("link") or d.get("bidUrl")
    d["status"] = d.get("status") or "Open"
    return d


async def list_bids(keyword: Optional[str] = None, limit: int = 50) -> List[Dict[str, Any]]:
    """List bids from MongoDB. Filter by keyword (case-insensitive) or search in title if provided."""
    coll = MongoDB.get_collection(Collections.RAW_BIDS)
    q = {}
    if keyword and keyword.strip():
        kw = keyword.strip()
        # Match keyword_searched or title contains keyword
        q["$or"] = [
            {"keyword_searched": {"$regex": kw, "$options": "i"}},
            {"title": {"$regex": kw, "$options": "i"}},
            {"bid_title": {"$regex": kw, "$options": "i"}},
            {"tender_title": {"$regex": kw, "$options": "i"}},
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
        {"$set": {"keywords": keywords, "max_pages": max_pages, "updated_at": datetime.utcnow()}},
        upsert=True,
    )


async def trigger_crawl() -> Optional[str]:
    """Trigger scheduled crawl task now. Returns Celery task_id or None if Celery unavailable."""
    try:
        from app.tasks.scrape_tasks import scrape_gem_scheduled
        result = scrape_gem_scheduled.delay()
        return str(result.id)
    except Exception as e:
        logger.warning(f"Could not trigger Celery crawl: {e}")
        return None


async def get_bid_by_id(bid_id: str) -> Optional[Dict[str, Any]]:
    """Get single bid by MongoDB _id."""
    try:
        oid = ObjectId(bid_id)
    except Exception:
        return None
    coll = MongoDB.get_collection(Collections.RAW_BIDS)
    doc = await coll.find_one({"_id": oid})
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
        {"$set": {"ai_analysis": analysis, "compliance": compliance, "analyzed_at": datetime.utcnow()}},
    )
    return {"analysis": analysis, "compliance": compliance}


async def _get_bid_doc(bid_id: str) -> Optional[Dict[str, Any]]:
    try:
        oid = ObjectId(bid_id)
    except Exception:
        return None
    coll = MongoDB.get_collection(Collections.RAW_BIDS)
    return await coll.find_one({"_id": oid})
