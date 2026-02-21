"""
Phase 4: Market Intelligence / Analytics – per doc.
Bid statistics, category insights, win-loss analysis.
"""

import logging
from datetime import datetime, timedelta
from typing import Any, Dict, List

from app.database import MongoDB, Collections

logger = logging.getLogger(__name__)


async def get_bid_statistics() -> Dict[str, Any]:
    """Aggregate bid statistics for dashboard."""
    coll = MongoDB.get_collection(Collections.RAW_BIDS)
    total = await coll.count_documents({})
    last_7d = await coll.count_documents({
        "scraped_at": {"$gte": datetime.utcnow() - timedelta(days=7)}
    })
    analyzed = await coll.count_documents({"ai_analysis": {"$exists": True, "$ne": None}})
    by_status = {}
    cursor = coll.aggregate([
        {"$group": {"_id": "$compliance.status", "count": {"$sum": 1}}}
    ])
    async for doc in cursor:
        by_status[doc["_id"] or "NOT_CHECKED"] = doc["count"]
    return {
        "total_bids": total,
        "bids_last_7_days": last_7d,
        "analyzed_count": analyzed,
        "by_compliance_status": by_status,
    }


async def get_category_insights() -> List[Dict[str, Any]]:
    """Bids by keyword/category."""
    coll = MongoDB.get_collection(Collections.RAW_BIDS)
    cursor = coll.aggregate([
        {"$match": {"keyword_searched": {"$exists": True, "$ne": ""}}},
        {"$group": {"_id": "$keyword_searched", "count": {"$sum": 1}}},
        {"$sort": {"count": -1}},
        {"$limit": 20},
    ])
    return [{"keyword": d["_id"], "count": d["count"]} async for d in cursor]


async def get_recent_activity(limit: int = 10) -> List[Dict[str, Any]]:
    """Recently scraped/analyzed bids."""
    coll = MongoDB.get_collection(Collections.RAW_BIDS)
    cursor = coll.find({}).sort("scraped_at", -1).limit(limit)
    results = []
    async for doc in cursor:
        results.append({
            "bid_id": doc.get("id") or doc.get("bid_id") or str(doc.get("_id")),
            "title": (doc.get("title") or doc.get("bid_title") or "")[:80],
            "scraped_at": doc.get("scraped_at").isoformat() if doc.get("scraped_at") else None,
            "analyzed": "ai_analysis" in doc and doc.get("ai_analysis"),
        })
    return results
