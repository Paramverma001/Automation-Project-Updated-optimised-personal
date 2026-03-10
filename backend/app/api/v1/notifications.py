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


# ---------------------------------------------------------------------------
# User preference models
# ---------------------------------------------------------------------------

class PreferencesUpdate(BaseModel):
    in_app_notifications: Optional[bool] = None
    email_alerts_new_bids: Optional[bool] = None
    alert_keywords: Optional[List[str]] = Field(None, max_length=20)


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
