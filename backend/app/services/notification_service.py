"""
Phase 7: Notifications and alerts.
Stored in MongoDB; email send is optional (no-op when SMTP not configured).
"""

import logging
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from bson import ObjectId

from app.database import MongoDB, Collections

logger = logging.getLogger(__name__)


def _serialize(doc: Dict[str, Any]) -> Dict[str, Any]:
    out = dict(doc)
    out["id"] = str(doc["_id"])
    out.pop("_id", None)
    if out.get("created_at") and hasattr(out["created_at"], "isoformat"):
        out["created_at"] = out["created_at"].isoformat()
    if out.get("read_at") and hasattr(out["read_at"], "isoformat"):
        out["read_at"] = out["read_at"].isoformat()
    return out


async def create_notification(
    user_id: str,
    title: str,
    body: str = "",
    notification_type: str = "info",
    link: Optional[str] = None,
    send_email: bool = False,
) -> Dict[str, Any]:
    """Create a notification for a user. Optionally send email (no-op if SMTP not set)."""
    coll = MongoDB.get_collection(Collections.NOTIFICATIONS)
    now = datetime.now(timezone.utc)
    doc = {
        "user_id": str(user_id),
        "title": title,
        "body": body,
        "type": notification_type,
        "link": link,
        "read": False,
        "read_at": None,
        "created_at": now,
    }
    r = await coll.insert_one(doc)
    doc["_id"] = r.inserted_id

    # Best-effort real-time broadcast over WebSocket
    try:
        from app.services.ws_manager import ws_manager
        import asyncio

        def _on_ws_error(task):
            if task.exception():
                logger.debug("WebSocket broadcast failed: %s", task.exception())

        t = asyncio.create_task(ws_manager.broadcast_to_user(user_id, _serialize(doc)))
        t.add_done_callback(_on_ws_error)
    except Exception:
        pass

    if send_email:
        try:
            from uuid import UUID
            from sqlalchemy import select
            from app.database import async_session_maker
            from app.models.user import User
            from app.utils.email import send_notification_email
            async with async_session_maker() as session:
                uid = UUID(user_id) if isinstance(user_id, str) and len(user_id) == 36 else user_id
                result = await session.execute(select(User.email).where(User.id == uid))
                row = result.scalars().first()
                if row:
                    await send_notification_email(row, title, body, link=link)
                else:
                    logger.debug("Notification email skipped: no user email for %s", user_id)
        except Exception as e:
            logger.warning("Notification email skip or failed: %s", e)

    return _serialize(doc)


async def list_notifications(
    user_id: str,
    skip: int = 0,
    limit: int = 50,
    unread_only: bool = False,
) -> Dict[str, Any]:
    """List notifications for user."""
    coll = MongoDB.get_collection(Collections.NOTIFICATIONS)
    q = {"user_id": str(user_id)}
    if unread_only:
        q["read"] = False
    total = await coll.count_documents(q)
    cursor = coll.find(q).sort("created_at", -1).skip(skip).limit(limit)
    items = [_serialize(d) async for d in cursor]
    return {"data": items, "meta": {"total": total, "skip": skip, "limit": limit}}


async def mark_read(notification_id: str, user_id: str) -> Optional[Dict[str, Any]]:
    """Mark one notification as read."""
    try:
        oid = ObjectId(notification_id)
    except Exception:
        return None
    coll = MongoDB.get_collection(Collections.NOTIFICATIONS)
    now = datetime.now(timezone.utc)
    result = await coll.find_one_and_update(
        {"_id": oid, "user_id": str(user_id)},
        {"$set": {"read": True, "read_at": now}},
        return_document=True,
    )
    return _serialize(result) if result else None


async def mark_all_read(user_id: str) -> int:
    """Mark all notifications for user as read. Returns count updated."""
    coll = MongoDB.get_collection(Collections.NOTIFICATIONS)
    now = datetime.now(timezone.utc)
    result = await coll.update_many(
        {"user_id": str(user_id), "read": False},
        {"$set": {"read": True, "read_at": now}},
    )
    return result.modified_count


async def get_unread_count(user_id: str) -> int:
    """Count unread notifications for user."""
    coll = MongoDB.get_collection(Collections.NOTIFICATIONS)
    return await coll.count_documents({"user_id": str(user_id), "read": False})


async def clear_all(user_id: str) -> int:
    """Delete all notifications for user. Returns count deleted."""
    coll = MongoDB.get_collection(Collections.NOTIFICATIONS)
    result = await coll.delete_many({"user_id": str(user_id)})
    return result.deleted_count
