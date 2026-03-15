"""Phase 7: Notifications and alerts API (REST + WebSocket)."""

import asyncio
import logging
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, WebSocket, Query, HTTPException
from pydantic import BaseModel, Field

from app.api.v1.auth import current_active_user
from app.config import settings
from app.models.user import User
from app.services.notification_service import (
    list_notifications,
    mark_read as svc_mark_read,
    mark_all_read,
    get_unread_count,
    clear_all as svc_clear_all,
)
from app.services.ws_manager import ws_manager

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/notifications", tags=["Notifications"])


@router.get("", response_model=Dict[str, Any])
async def get_notifications(
    skip: int = 0,
    limit: int = 50,
    unread_only: bool = False,
    current_user: User = Depends(current_active_user),
):
    """List notifications for current user."""
    user_id = str(current_user.id)
    return await list_notifications(user_id, skip=skip, limit=limit, unread_only=unread_only)


@router.get("/unread-count")
async def unread_count(current_user: User = Depends(current_active_user)):
    """Get unread notification count (for bell badge)."""
    count = await get_unread_count(str(current_user.id))
    return {"count": count}


@router.patch("/{notification_id}", response_model=Dict[str, Any])
async def patch_mark_read(
    notification_id: str,
    current_user: User = Depends(current_active_user),
):
    """Mark one notification as read."""
    r = await svc_mark_read(notification_id, str(current_user.id))
    if not r:
        raise HTTPException(status_code=404, detail="Notification not found")
    return {"data": r}


@router.post("/mark-all-read")
async def post_mark_all_read(current_user: User = Depends(current_active_user)):
    """Mark all notifications as read."""
    count = await mark_all_read(str(current_user.id))
    return {"marked": count}


@router.delete("")
async def delete_clear_all(current_user: User = Depends(current_active_user)):
    """Clear (delete) all notifications for the current user."""
    count = await svc_clear_all(str(current_user.id))
    return {"deleted": count}


# ---------------------------------------------------------------------------
# User preference models
# ---------------------------------------------------------------------------

class PreferencesUpdate(BaseModel):
    in_app_notifications: Optional[bool] = None
    email_alerts_new_bids: Optional[bool] = None
    email_deadline_reminder: Optional[bool] = None
    alert_keywords: Optional[List[str]] = Field(None, max_length=20)
    items_per_page: Optional[int] = None
    date_format: Optional[str] = None
    email_digest: Optional[str] = None
    show_help_tips: Optional[bool] = None
    auto_save_drafts: Optional[bool] = None
    compact_mode: Optional[bool] = None


# ---------------------------------------------------------------------------
# Settings schema (dynamic UI config)
# ---------------------------------------------------------------------------

SETTINGS_SCHEMA = {
    "categories": [
        {
            "id": "notifications",
            "label": "Notifications",
            "icon": "bell",
            "description": "Control how and when you receive alerts",
            "fields": [
                {
                    "key": "in_app_notifications",
                    "type": "toggle",
                    "label": "In-app notifications",
                    "description": "Show notifications in the app header",
                    "default": True,
                },
                {
                    "key": "email_alerts_new_bids",
                    "type": "toggle",
                    "label": "Email alerts for new bids",
                    "description": "Receive email when new bids match your keywords",
                    "default": True,
                },
                {
                    "key": "email_deadline_reminder",
                    "type": "toggle",
                    "label": "Deadline reminders",
                    "description": "Email reminder for upcoming bid deadlines",
                    "default": True,
                },
                {
                    "key": "alert_keywords",
                    "type": "keywords",
                    "label": "Alert keywords",
                    "description": "Comma-separated. Leave empty for all bids.",
                    "placeholder": "e.g. laptop, server, networking",
                    "maxItems": 20,
                },
            ],
        },
        {
            "id": "display",
            "label": "Display",
            "icon": "layout",
            "description": "Customize how data is shown",
            "fields": [
                {
                    "key": "items_per_page",
                    "type": "select",
                    "label": "Items per page",
                    "description": "Rows shown in bids and responses lists",
                    "options": [
                        {"value": 10, "label": "10"},
                        {"value": 25, "label": "25"},
                        {"value": 50, "label": "50"},
                    ],
                    "default": 25,
                },
                {
                    "key": "date_format",
                    "type": "select",
                    "label": "Date format",
                    "description": "How dates are displayed",
                    "options": [
                        {"value": "DD/MM/YYYY", "label": "DD/MM/YYYY (e.g. 15/03/2025)"},
                        {"value": "MM/DD/YYYY", "label": "MM/DD/YYYY (e.g. 03/15/2025)"},
                    ],
                    "default": "DD/MM/YYYY",
                },
                {
                    "key": "compact_mode",
                    "type": "toggle",
                    "label": "Compact mode",
                    "description": "Denser tables for more data on screen",
                    "default": False,
                },
            ],
        },
        {
            "id": "email",
            "label": "Email",
            "icon": "mail",
            "description": "Email notification preferences",
            "fields": [
                {
                    "key": "email_digest",
                    "type": "select",
                    "label": "Digest frequency",
                    "description": "When to receive email notifications",
                    "options": [
                        {"value": "immediate", "label": "Immediate (as alerts occur)"},
                        {"value": "daily", "label": "Daily digest"},
                    ],
                    "default": "immediate",
                },
            ],
        },
        {
            "id": "general",
            "label": "General",
            "icon": "settings",
            "description": "Application behavior",
            "fields": [
                {
                    "key": "show_help_tips",
                    "type": "toggle",
                    "label": "Show help tips",
                    "description": "Display contextual tips when using the platform",
                    "default": True,
                },
                {
                    "key": "auto_save_drafts",
                    "type": "toggle",
                    "label": "Auto-save drafts",
                    "description": "Automatically save response drafts as you type",
                    "default": True,
                },
            ],
        },
    ],
}


@router.get("/preferences/schema")
async def get_preferences_schema(current_user: User = Depends(current_active_user)):
    """Return dynamic schema for settings UI."""
    return SETTINGS_SCHEMA


# ---------------------------------------------------------------------------
# Preferences API
# ---------------------------------------------------------------------------

@router.get("/preferences")
async def get_preferences(current_user: User = Depends(current_active_user)):
    from app.services.alert_service import get_user_preferences
    return await get_user_preferences(str(current_user.id))


@router.put("/preferences")
async def put_preferences(
    body: PreferencesUpdate,
    current_user: User = Depends(current_active_user),
):
    from app.services.alert_service import update_user_preferences
    prefs = body.model_dump(exclude_none=True)
    return await update_user_preferences(str(current_user.id), prefs)


# ---------------------------------------------------------------------------
# WebSocket endpoint
# ---------------------------------------------------------------------------

def _decode_ws_token(token: str) -> Optional[str]:
    """Validate JWT and return user_id (sub claim) or None."""
    try:
        from jose import jwt as jose_jwt, JWTError
        payload = jose_jwt.decode(
            token,
            settings.JWT_SECRET_KEY,
            algorithms=[settings.JWT_ALGORITHM],
            audience=["fastapi-users:auth"],
        )
        sub = payload.get("sub")
        return str(sub) if sub else None
    except Exception:
        return None


@router.websocket("/ws")
async def ws_notifications(websocket: WebSocket, token: str = Query("")):
    user_id = _decode_ws_token(token)
    if not user_id:
        await websocket.close(code=4001, reason="Invalid or expired token")
        return

    await ws_manager.connect(websocket, user_id)
    try:
        while True:
            try:
                data = await asyncio.wait_for(websocket.receive_text(), timeout=45)
                if data == "ping":
                    await websocket.send_text("pong")
            except asyncio.TimeoutError:
                try:
                    await websocket.send_text("ping")
                except Exception:
                    break
    except Exception:
        pass
    finally:
        ws_manager.disconnect(websocket, user_id)
