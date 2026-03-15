"""User profile: GET/PATCH extended profile (first_name, phone, etc.)."""

import json
import logging
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from fastapi.responses import FileResponse
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.v1.auth import current_active_user
from app.database import get_async_session
from app.models.user import User, UserProfile
from app.schemas.user import UserProfileUpdate
from app.services.storage_service import store_avatar, get_avatar_path

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/users", tags=["Users"])

EDIT_COOLDOWN_HOURS = 48


def _can_edit(profile: UserProfile) -> tuple[bool, Optional[datetime]]:
    """Return (can_edit, next_editable_at)."""
    le = getattr(profile, "last_edited_at", None)
    if le is None:
        return True, None
    # MySQL returns naive datetimes; ensure UTC for comparison
    if le.tzinfo is None:
        le = le.replace(tzinfo=timezone.utc)
    cutoff = datetime.now(timezone.utc) - timedelta(hours=EDIT_COOLDOWN_HOURS)
    if le > cutoff:
        next_at = le + timedelta(hours=EDIT_COOLDOWN_HOURS)
        return False, next_at
    return True, None


async def _get_or_create(session: AsyncSession, user_id: str) -> UserProfile:
    result = await session.execute(
        select(UserProfile).where(UserProfile.user_id == user_id)
    )
    profile = result.scalar_one_or_none()
    if not profile:
        profile = UserProfile(
            user_id=user_id,
            created_at=datetime.now(timezone.utc),
            updated_at=datetime.now(timezone.utc),
        )
        session.add(profile)
        await session.commit()
        await session.refresh(profile)
    return profile


def _to_read(p: UserProfile) -> dict:
    prefs = {}
    if p.preferences:
        try:
            prefs = json.loads(p.preferences)
        except (json.JSONDecodeError, TypeError):
            pass
    can_edit, next_editable_at = _can_edit(p)
    out = {
        "user_id": p.user_id,
        "default_organization_id": p.default_organization_id,
        "first_name": p.first_name,
        "last_name": p.last_name,
        "phone": p.phone,
        "designation": p.designation,
        "department": p.department,
        "avatar_url": p.avatar_url,
        "preferences": prefs,
        "created_at": p.created_at,
        "updated_at": p.updated_at,
        "can_edit": can_edit,
        "next_editable_at": next_editable_at.isoformat() if next_editable_at else None,
    }
    return out


@router.get("/profile")
async def get_profile(
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
):
    profile = await _get_or_create(session, str(user.id))
    return _to_read(profile)


@router.patch("/profile")
async def update_profile(
    body: UserProfileUpdate,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
):
    profile = await _get_or_create(session, str(user.id))
    can_edit, next_at = _can_edit(profile)
    if not can_edit and next_at:
        raise HTTPException(
            status_code=403,
            detail=f"Profile can be edited again after {next_at.strftime('%Y-%m-%d %H:%M')} UTC (48-hour cooldown).",
        )
    data = body.model_dump(exclude_unset=True)
    if not data:
        raise HTTPException(status_code=422, detail="No fields to update")

    for field, value in data.items():
        if field == "preferences":
            setattr(profile, field, json.dumps(value) if value else None)
        elif field == "default_organization_id" and value is not None:
            setattr(profile, field, str(value))
        else:
            setattr(profile, field, value)

    now = datetime.now(timezone.utc)
    profile.updated_at = now
    if hasattr(profile, "last_edited_at"):
        profile.last_edited_at = now
    session.add(profile)
    await session.commit()
    await session.refresh(profile)
    logger.info("Profile updated for user %s", user.id)
    return _to_read(profile)


@router.post("/profile/avatar")
async def upload_avatar(
    file: UploadFile = File(...),
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
):
    """Upload avatar image (JPEG, PNG, GIF, WebP; max 2MB). Returns profile with new avatar_url."""
    profile = await _get_or_create(session, str(user.id))
    can_edit, next_at = _can_edit(profile)
    if not can_edit and next_at:
        raise HTTPException(
            status_code=403,
            detail=f"Profile can be edited again after {next_at.strftime('%Y-%m-%d %H:%M')} UTC (48-hour cooldown).",
        )
    allowed = {"image/jpeg", "image/jpg", "image/png", "image/gif", "image/webp"}
    ct = (file.content_type or "").lower().strip()
    if not ct or ct not in allowed:
        raise HTTPException(
            status_code=400,
            detail="Invalid file type. Use JPEG, PNG, GIF, or WebP.",
        )
    content = await file.read()
    if len(content) > 2 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="File too large. Max 2MB.")
    content_type = "image/jpeg" if ct == "image/jpg" else ct
    try:
        avatar_url = store_avatar(
            str(user.id), content, content_type, file.filename or ""
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    now = datetime.now(timezone.utc)
    profile.avatar_url = avatar_url
    profile.updated_at = now
    if hasattr(profile, "last_edited_at"):
        profile.last_edited_at = now
    session.add(profile)
    await session.commit()
    await session.refresh(profile)
    logger.info("Avatar uploaded for user %s", user.id)
    return _to_read(profile)


@router.get("/profile/avatar/{filename}")
async def serve_avatar(filename: str):
    """Serve avatar image (public, no auth required for img src)."""
    path = get_avatar_path(filename)
    if not path:
        raise HTTPException(status_code=404, detail="Avatar not found")
    media = "image/jpeg"
    if filename.lower().endswith(".png"):
        media = "image/png"
    elif filename.lower().endswith(".gif"):
        media = "image/gif"
    elif filename.lower().endswith(".webp"):
        media = "image/webp"
    return FileResponse(path, media_type=media)
