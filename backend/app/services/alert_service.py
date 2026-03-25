"""Alert rules and user notification preferences (MongoDB-backed)."""

import logging
from typing import Any, Dict, List
from urllib.parse import quote

from app.database import MongoDB

logger = logging.getLogger(__name__)

COLLECTION = "user_preferences"

DEFAULTS: Dict[str, Any] = {
    "in_app_notifications": True,
    "email_alerts_new_bids": True,
    "email_deadline_reminder": True,
    "alert_keywords": [],
    "items_per_page": 25,
    "date_format": "DD/MM/YYYY",
    "email_digest": "immediate",
    "show_help_tips": True,
    "auto_save_drafts": True,
    "compact_mode": False,
}


async def get_user_preferences(user_id: str) -> Dict[str, Any]:
    coll = MongoDB.get_collection(COLLECTION)
    doc = await coll.find_one({"user_id": user_id})
    if not doc:
        return {**DEFAULTS, "user_id": user_id}
    return {
        "user_id": doc.get("user_id", user_id),
        "in_app_notifications": doc.get("in_app_notifications", DEFAULTS["in_app_notifications"]),
        "email_alerts_new_bids": doc.get("email_alerts_new_bids", DEFAULTS["email_alerts_new_bids"]),
        "email_deadline_reminder": doc.get("email_deadline_reminder", DEFAULTS["email_deadline_reminder"]),
        "alert_keywords": doc.get("alert_keywords", DEFAULTS["alert_keywords"]),
        "items_per_page": doc.get("items_per_page", DEFAULTS["items_per_page"]),
        "date_format": doc.get("date_format", DEFAULTS["date_format"]),
        "email_digest": doc.get("email_digest", DEFAULTS["email_digest"]),
        "show_help_tips": doc.get("show_help_tips", DEFAULTS["show_help_tips"]),
        "auto_save_drafts": doc.get("auto_save_drafts", DEFAULTS["auto_save_drafts"]),
        "compact_mode": doc.get("compact_mode", DEFAULTS["compact_mode"]),
    }


async def update_user_preferences(user_id: str, prefs: dict) -> Dict[str, Any]:
    coll = MongoDB.get_collection(COLLECTION)

    update_fields: Dict[str, Any] = {}

    if "in_app_notifications" in prefs:
        update_fields["in_app_notifications"] = bool(prefs["in_app_notifications"])

    if "email_alerts_new_bids" in prefs:
        update_fields["email_alerts_new_bids"] = bool(prefs["email_alerts_new_bids"])

    if "email_deadline_reminder" in prefs:
        update_fields["email_deadline_reminder"] = bool(prefs["email_deadline_reminder"])

    if "alert_keywords" in prefs:
        raw = prefs["alert_keywords"]
        if not isinstance(raw, list):
            raw = []
        keywords = [str(k).strip()[:100] for k in raw if str(k).strip()]
        update_fields["alert_keywords"] = keywords[:20]

    if "items_per_page" in prefs:
        try:
            v = int(prefs["items_per_page"]) if prefs["items_per_page"] is not None else None
            if v in (10, 25, 50):
                update_fields["items_per_page"] = v
        except (TypeError, ValueError):
            pass

    if "date_format" in prefs:
        v = str(prefs["date_format"]).strip()
        if v in ("DD/MM/YYYY", "MM/DD/YYYY"):
            update_fields["date_format"] = v

    if "email_digest" in prefs:
        v = str(prefs["email_digest"]).strip()
        if v in ("immediate", "daily"):
            update_fields["email_digest"] = v

    if "show_help_tips" in prefs:
        update_fields["show_help_tips"] = bool(prefs["show_help_tips"])

    if "auto_save_drafts" in prefs:
        update_fields["auto_save_drafts"] = bool(prefs["auto_save_drafts"])

    if "compact_mode" in prefs:
        update_fields["compact_mode"] = bool(prefs["compact_mode"])

    if update_fields:
        await coll.update_one(
            {"user_id": user_id},
            {"$set": update_fields, "$setOnInsert": {"user_id": user_id}},
            upsert=True,
        )

    return await get_user_preferences(user_id)


async def check_and_send_alerts(bids: list, keyword: str) -> None:
    """For each user with email_alerts_new_bids enabled, if keyword matches
    any of their alert_keywords (empty list = match all), create a
    notification and send an email."""
    from app.services.notification_service import create_notification

    coll = MongoDB.get_collection(COLLECTION)
    cursor = coll.find({"email_alerts_new_bids": True})

    async for doc in cursor:
        uid = doc.get("user_id")
        if not uid:
            continue

        user_keywords: List[str] = doc.get("alert_keywords", [])
        if user_keywords and not any(
            keyword.lower() in kw.lower() for kw in user_keywords
        ):
            continue

        bid_titles = ", ".join(
            str(b.get("title") or b.get("bid_number") or "bid")[:60] for b in bids[:5]
        )
        suffix = f" (+{len(bids) - 5} more)" if len(bids) > 5 else ""

        try:
            await create_notification(
                user_id=uid,
                title=f"New bids matching \"{keyword}\"",
                body=f"{bid_titles}{suffix}",
                notification_type="alert",
                link=f"/bids?q={quote(keyword, safe='')}",
                send_email=True,
            )
        except Exception as exc:
            logger.warning("Alert send failed for user %s: %s", uid, exc)
