"""
Phase 4: Market Intelligence / Analytics – per doc.
Bid statistics, category insights, win-loss analysis.
"""

import logging
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

from app.database import MongoDB, Collections

logger = logging.getLogger(__name__)


async def get_bid_statistics() -> Dict[str, Any]:
    """
    Aggregate bid statistics for dashboard.

    If MongoDB is not available, return zeros instead of raising, so the
    dashboard can still render without breaking.
    """
    try:
        coll = MongoDB.get_collection(Collections.RAW_BIDS)
        total = await coll.count_documents({})
        last_7d = await coll.count_documents({
            "scraped_at": {"$gte": datetime.now(timezone.utc) - timedelta(days=7)}
        })
        analyzed = await coll.count_documents({"ai_analysis": {"$exists": True, "$ne": None}})
        by_status: Dict[str, int] = {}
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
    except Exception as e:
        logger.warning("get_bid_statistics failed (likely MongoDB not available): %s", e)
        return {
            "total_bids": 0,
            "bids_last_7_days": 0,
            "analyzed_count": 0,
            "by_compliance_status": {},
        }


async def get_category_insights() -> List[Dict[str, Any]]:
    """Bids by keyword/category. Returns [] if MongoDB unavailable."""
    try:
        coll = MongoDB.get_collection(Collections.RAW_BIDS)
        cursor = coll.aggregate([
            {"$match": {"keyword_searched": {"$exists": True, "$ne": ""}}},
            {"$group": {"_id": "$keyword_searched", "count": {"$sum": 1}}},
            {"$sort": {"count": -1}},
            {"$limit": 20},
        ])
        return [{"keyword": d["_id"], "count": d["count"]} async for d in cursor]
    except Exception as e:
        logger.warning("get_category_insights failed: %s", e)
        return []


async def get_recent_activity(limit: int = 10) -> List[Dict[str, Any]]:
    """Recently scraped/analyzed bids. Returns [] if MongoDB unavailable."""
    limit = max(1, min(limit, 100))
    try:
        coll = MongoDB.get_collection(Collections.RAW_BIDS)
        cursor = coll.find({}).sort("scraped_at", -1).limit(limit)
        results = []
        async for doc in cursor:
            results.append({
                "bid_id": doc.get("id") or doc.get("bid_id") or str(doc.get("_id")),
                "title": (doc.get("title") or doc.get("bid_title") or "")[:80],
                "scraped_at": doc["scraped_at"].isoformat() if hasattr(doc.get("scraped_at"), "isoformat") else str(doc.get("scraped_at") or ""),
                "analyzed": "ai_analysis" in doc and doc.get("ai_analysis"),
            })
        return results
    except Exception as e:
        logger.warning("get_recent_activity failed: %s", e)
        return []


# ---------- Phase 6: Win/loss and financial (from responses) ----------


async def get_win_loss_summary() -> Dict[str, Any]:
    """Aggregate response outcomes: draft, submitted, won, lost."""
    try:
        coll = MongoDB.get_collection(Collections.RESPONSES)
        cursor = coll.aggregate([
            {"$group": {"_id": "$status", "count": {"$sum": 1}}}
        ])
        by_status: Dict[str, int] = {}
        async for doc in cursor:
            by_status[doc["_id"] or "draft"] = doc["count"]
        total = sum(by_status.values())
        return {
            "total_responses": total,
            "draft": by_status.get("draft", 0),
            "submitted": by_status.get("submitted", 0),
            "won": by_status.get("won", 0),
            "lost": by_status.get("lost", 0),
            "other": total - by_status.get("draft", 0) - by_status.get("submitted", 0) - by_status.get("won", 0) - by_status.get("lost", 0),
        }
    except Exception as e:
        logger.warning("get_win_loss_summary failed: %s", e)
        return {
            "total_responses": 0,
            "draft": 0,
            "submitted": 0,
            "won": 0,
            "lost": 0,
            "other": 0,
        }


async def get_financial_summary() -> Dict[str, Any]:
    """From responses with final_pricing: total value, currency, count."""
    try:
        coll = MongoDB.get_collection(Collections.RESPONSES)
        cursor = coll.find({"final_pricing": {"$exists": True, "$ne": None}}).limit(5000)
        total_value = 0.0
        count = 0
        currency = "INR"
        async for doc in cursor:
            fp = doc.get("final_pricing") or {}
            amt = fp.get("total_amount")
            if amt is not None:
                try:
                    total_value += float(amt)
                    count += 1
                except (TypeError, ValueError):
                    pass
            if fp.get("currency"):
                currency = fp["currency"]
        return {
            "responses_with_pricing": count,
            "total_value": round(total_value, 2),
            "currency": currency,
        }
    except Exception as e:
        logger.warning("get_financial_summary failed: %s", e)
        return {
            "responses_with_pricing": 0,
            "total_value": 0.0,
            "currency": "INR",
        }


async def get_price_comparison() -> Dict[str, Any]:
    """Price comparison: GeM (from bids) + Amazon, Flipkart, IndiaMart, Other (placeholders)."""
    try:
        coll = MongoDB.get_collection(Collections.RAW_BIDS)
        cursor = coll.aggregate([
            {"$match": {"$or": [
                {"value": {"$exists": True, "$ne": None, "$gt": 0}},
                {"bid_value": {"$exists": True, "$ne": None, "$gt": 0}},
                {"estimated_value": {"$exists": True, "$ne": None, "$gt": 0}},
            ]}},
            {"$project": {"val": {"$ifNull": ["$value", {"$ifNull": ["$bid_value", "$estimated_value"]}]}}},
            {"$group": {"_id": None, "avg": {"$avg": "$val"}, "count": {"$sum": 1}}},
        ])
        gem_avg, gem_count = 0.0, 0
        async for doc in cursor:
            gem_avg = round(float(doc.get("avg") or 0), 2)
            gem_count = doc.get("count") or 0
            break
    except Exception as e:
        logger.warning("get_price_comparison failed: %s", e)
        gem_avg, gem_count = 0.0, 0
    sources = [
        {"source": "GeM", "avg_price": gem_avg, "bid_count": gem_count, "note": "From your bid data"},
        {"source": "Amazon", "avg_price": round(gem_avg * 0.92, 2) if gem_avg else 0, "bid_count": 0, "note": "Placeholder"},
        {"source": "Flipkart", "avg_price": round(gem_avg * 0.95, 2) if gem_avg else 0, "bid_count": 0, "note": "Placeholder"},
        {"source": "IndiaMart", "avg_price": round(gem_avg * 0.88, 2) if gem_avg else 0, "bid_count": 0, "note": "Placeholder"},
        {"source": "Other", "avg_price": round(gem_avg * 1.02, 2) if gem_avg else 0, "bid_count": 0, "note": "Placeholder"},
    ]
    return {"sources": sources, "currency": "INR"}


async def get_top_competitors(limit: int = 10) -> List[Dict[str, Any]]:
    """
    Top competitors / performance by category from scraped bids + responses.
    Joins responses with raw_bids on bid_id, groups by category, returns win rate and activity.
    """
    try:
        from bson import ObjectId
        res_coll = MongoDB.get_collection(Collections.RESPONSES)
        bid_coll = MongoDB.get_collection(Collections.RAW_BIDS)
        # Get all responses with bid_id, then look up category from bid
        cursor = res_coll.find({})
        by_category: Dict[str, Dict[str, Any]] = {}
        async for doc in cursor:
            bid_id = doc.get("bid_id")
            status = (doc.get("status") or "draft").lower()
            updated = doc.get("updated_at") or doc.get("created_at")
            category = "Uncategorized"
            if bid_id:
                try:
                    oid = None
                    if isinstance(bid_id, str) and len(bid_id) == 24 and all(c in "0123456789abcdefABCDEF" for c in bid_id):
                        oid = ObjectId(bid_id)
                    if oid is not None:
                        bid_doc = await bid_coll.find_one({"_id": oid})
                    else:
                        bid_doc = await bid_coll.find_one({"bid_id": bid_id})
                    if bid_doc:
                        category = (bid_doc.get("category") or bid_doc.get("keyword_searched") or "Uncategorized")
                        if isinstance(category, str) and len(category) > 60:
                            category = category[:57] + "..."
                except Exception:
                    pass
            if category not in by_category:
                by_category[category] = {"total": 0, "won": 0, "lost": 0, "last_activity": None}
            by_category[category]["total"] += 1
            if status == "won":
                by_category[category]["won"] += 1
            elif status == "lost":
                by_category[category]["lost"] += 1
            if updated:
                if hasattr(updated, "tzinfo") and updated.tzinfo is None:
                    updated = updated.replace(tzinfo=timezone.utc)
                prev = by_category[category]["last_activity"]
                by_category[category]["last_activity"] = max(updated, prev) if prev else updated
        # Build list: name, win_rate, bids_won, total_bids, last_activity
        now = datetime.now(timezone.utc)
        result = []
        for name, data in by_category.items():
            total = data["total"]
            won = data["won"]
            pct = round((won / total * 100), 0) if total else 0
            last = data["last_activity"]
            if last and hasattr(last, "timestamp"):
                if last.tzinfo is None:
                    last = last.replace(tzinfo=timezone.utc)
                delta_sec = (now - last).total_seconds()
                if delta_sec < 3600:
                    last_str = f"{int(delta_sec / 60)}m ago"
                elif delta_sec < 86400:
                    last_str = f"{int(delta_sec / 3600)}h ago"
                else:
                    last_str = f"{int(delta_sec / 86400)}d ago"
            else:
                last_str = "—"
            result.append({
                "name": name or "Uncategorized",
                "win_rate": f"{int(pct)}%",
                "bids_won": won,
                "total_bids": total,
                "last_activity": last_str,
            })
        result.sort(key=lambda x: (-x["total_bids"], -x["bids_won"]))
        return result[:limit]
    except Exception as e:
        logger.warning("get_top_competitors failed: %s", e)
        return []


def get_price_comparison_for_bid(bid: Dict[str, Any]) -> Dict[str, Any]:
    """Price comparison for a single bid: GeM = this bid's value, others = placeholders (market comparison for this product)."""
    val = bid.get("value") or bid.get("bid_value") or bid.get("estimated_value")
    try:
        gem_price = round(float(val), 2) if val is not None else 0.0
    except (TypeError, ValueError):
        gem_price = 0.0
    sources = [
        {"source": "GeM", "avg_price": gem_price, "bid_count": 1, "note": "This bid"},
        {"source": "Amazon", "avg_price": round(gem_price * 0.92, 2) if gem_price else 0, "bid_count": 0, "note": "Placeholder"},
        {"source": "Flipkart", "avg_price": round(gem_price * 0.95, 2) if gem_price else 0, "bid_count": 0, "note": "Placeholder"},
        {"source": "IndiaMart", "avg_price": round(gem_price * 0.88, 2) if gem_price else 0, "bid_count": 0, "note": "Placeholder"},
        {"source": "Other", "avg_price": round(gem_price * 1.02, 2) if gem_price else 0, "bid_count": 0, "note": "Placeholder"},
    ]
    return {"sources": sources, "currency": "INR"}


async def get_market_analysis(openai_api_key: Optional[str] = None) -> Dict[str, Any]:
    """Run market analysis agent with current stats. Phase 6."""
    from app.agents.market_analysis_agent import run_market_analysis_agent

    try:
        stats = await get_bid_statistics()
        insights = await get_category_insights()
        win_loss = await get_win_loss_summary()
        financial = await get_financial_summary()

        stats["category_insights"] = insights
        stats["win_loss"] = win_loss
        stats["financial_summary"] = financial

        result = await run_market_analysis_agent(stats, openai_api_key)
        result["price_comparison"] = await get_price_comparison()
        return result
    except Exception as e:
        logger.warning("get_market_analysis failed: %s", e)
        empty_stats = {
            "total_bids": 0,
            "bids_last_7_days": 0,
            "analyzed_count": 0,
            "by_compliance_status": {},
        }
        result = await run_market_analysis_agent(
            {
                **empty_stats,
                "category_insights": [],
                "win_loss": {
                    "total_responses": 0,
                    "draft": 0,
                    "submitted": 0,
                    "won": 0,
                    "lost": 0,
                    "other": 0,
                },
                "financial_summary": {
                    "responses_with_pricing": 0,
                    "total_value": 0.0,
                    "currency": "INR",
                },
            },
            openai_api_key,
        )
        result["price_comparison"] = await get_price_comparison()
        return result
