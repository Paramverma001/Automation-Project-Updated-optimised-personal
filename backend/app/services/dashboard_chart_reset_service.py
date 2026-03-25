"""Persist dashboard chart reset snapshots per user (MongoDB)."""

import logging
from datetime import datetime, timezone
from typing import Any, Dict, List

from app.database import MongoDB, Collections

logger = logging.getLogger(__name__)

LIST_DEFAULT_LIMIT = 50
LIST_MAX_LIMIT = 100


def _serialize(doc: Dict[str, Any]) -> Dict[str, Any]:
    """API shape matches frontend: `at` (ISO), `stats`, optional `id`."""
    out: Dict[str, Any] = {
        "stats": doc.get("stats") or {},
    }
    if doc.get("_id") is not None:
        out["id"] = str(doc["_id"])
    created = doc.get("created_at")
    if created is not None and hasattr(created, "isoformat"):
        out["at"] = created.isoformat()
    elif isinstance(created, str):
        out["at"] = created
    else:
        out["at"] = None
    return out


async def save_chart_reset(
    user_id: str,
    organization_id: str,
    stats: Dict[str, Any],
) -> Dict[str, Any]:
    """Insert a chart reset report for the user within an organization. Returns serialized document."""
    coll = MongoDB.get_collection(Collections.DASHBOARD_CHART_RESETS)
    now = datetime.now(timezone.utc)
    doc = {
        "user_id": str(user_id),
        "organization_id": str(organization_id),
        "stats": stats if isinstance(stats, dict) else {},
        "created_at": now,
    }
    try:
        r = await coll.insert_one(doc)
        doc["_id"] = r.inserted_id
    except Exception as e:
        logger.exception("save_chart_reset failed: %s", e)
        raise
    return _serialize(doc)


async def list_chart_resets(
    user_id: str,
    organization_id: str,
    limit: int = LIST_DEFAULT_LIMIT,
) -> List[Dict[str, Any]]:
    """Newest first."""
    coll = MongoDB.get_collection(Collections.DASHBOARD_CHART_RESETS)
    lim = max(1, min(int(limit or LIST_DEFAULT_LIMIT), LIST_MAX_LIMIT))
    cursor = (
        coll.find({"user_id": str(user_id), "organization_id": str(organization_id)})
        .sort("created_at", -1)
        .limit(lim)
    )
    return [_serialize(d) async for d in cursor]


async def clear_chart_resets(user_id: str, organization_id: str) -> int:
    """Delete all chart reset reports for the user in this organization. Returns deleted count."""
    coll = MongoDB.get_collection(Collections.DASHBOARD_CHART_RESETS)
    result = await coll.delete_many({"user_id": str(user_id), "organization_id": str(organization_id)})
    return int(getattr(result, "deleted_count", 0) or 0)
