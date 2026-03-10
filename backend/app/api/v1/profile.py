"""User profile: GET/PATCH extended profile (first_name, phone, etc.)."""

import json
import logging
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.v1.auth import current_active_user
from app.database import get_async_session
from app.models.user import User, UserProfile
from app.schemas.user import UserProfileUpdate

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/users", tags=["Users"])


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
    return {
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
    }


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
    data = body.model_dump(exclude_unset=True)
    if not data:
        raise HTTPException(status_code=422, detail="No fields to update")

    for field, value in data.items():
        if field == "preferences":
            setattr(profile, field, json.dumps(value) if value else None)
        else:
            setattr(profile, field, value)

    profile.updated_at = datetime.now(timezone.utc)
    session.add(profile)
    await session.commit()
    await session.refresh(profile)
    logger.info("Profile updated for user %s", user.id)
    return _to_read(profile)
