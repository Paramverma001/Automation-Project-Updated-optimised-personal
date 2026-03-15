"""History endpoints: search keywords + counts + last fetched."""

from datetime import datetime, timezone
from typing import List, Dict, Any

from fastapi import APIRouter, Depends
from bson import ObjectId  # type: ignore

from app.api.v1.auth import current_active_user
from app.database import MongoDB, Collections
from app.models.user import User


router = APIRouter(prefix="/history", tags=["History"])


def _serialize_dt(dt: datetime | None) -> str | None:
  if not dt:
    return None
  if dt.tzinfo is None:
    dt = dt.replace(tzinfo=timezone.utc)
  return dt.isoformat()


@router.get("/searches")
async def get_search_history(current_user: User = Depends(current_active_user)) -> List[Dict[str, Any]]:
  """
  Return recent search history: per keyword how many bids we have
  and when we last scraped for that keyword.
  """
  coll = MongoDB.get_collection(Collections.RAW_BIDS)

  pipeline = [
    {
      "$group": {
        "_id": {
          "keyword": {"$ifNull": ["$keyword_searched", ""]},
        },
        "bids_total": {"$sum": 1},
        "last_scraped_at": {"$max": "$scraped_at"},
      }
    },
    {
      "$project": {
        "_id": 0,
        "keyword": "$_id.keyword",
        "bids_total": 1,
        "last_scraped_at": 1,
      }
    },
    {
      "$sort": {
        "last_scraped_at": -1,
      }
    },
    {
      "$limit": 50,
    },
  ]

  docs = await coll.aggregate(pipeline).to_list(length=50)

  history: List[Dict[str, Any]] = []
  for d in docs:
    keyword = (d.get("keyword") or "").strip()
    history.append(
      {
        "keyword": keyword or "(all bids)",
        "bids_total": int(d.get("bids_total", 0)),
        "last_scraped_at": _serialize_dt(d.get("last_scraped_at")),
      }
    )

  return history


@router.delete("/searches")
async def clear_search_history(current_user: User = Depends(current_active_user)) -> Dict[str, Any]:
  """
  Delete all stored bids from MongoDB. This clears the search history.
  Use with caution – this permanently removes all fetched bids.
  """
  coll = MongoDB.get_collection(Collections.RAW_BIDS)
  result = await coll.delete_many({})
  return {
    "deleted_count": result.deleted_count,
    "message": f"Cleared {result.deleted_count} bid(s) from history.",
  }
