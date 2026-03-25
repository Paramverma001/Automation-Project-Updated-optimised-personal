"""Resolve active workspace for multi-tenant Mongo/API scoping."""

from typing import Optional

from fastapi import Depends, Header, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.v1.auth import current_active_user
from app.database import get_async_session
from app.models.user import User, UserProfile
from app.services.organization_service import OrganizationService

PERSONAL_PREFIX = "personal:"


def personal_workspace_id(user_id: str) -> str:
    """Isolated Mongo scope for users who have not joined (or selected) an organization."""
    return f"{PERSONAL_PREFIX}{user_id}"


async def get_active_organization_id(
    current_user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    x_organization_id: Optional[str] = Header(None, alias="X-Organization-Id"),
) -> str:
    """
    Workspace id for data APIs:
    - X-Organization-Id: a real organization the user belongs to, or this user's personal token
      ``personal:{user_id}``.
    - Otherwise: profile default_organization_id if still a member.
    - Otherwise: ``personal:{user_id}`` (no organization required).
    """
    user_id_str = str(current_user.id)
    personal = personal_workspace_id(user_id_str)

    raw_header = (x_organization_id or "").strip() or None

    if raw_header and raw_header.startswith(PERSONAL_PREFIX):
        if raw_header != personal:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Invalid personal workspace.",
            )
        return personal

    if raw_header:
        svc = OrganizationService(session)
        if not await svc.check_user_permission(current_user.id, raw_header, required_roles=None):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You are not a member of this organization.",
            )
        return raw_header

    result = await session.execute(
        select(UserProfile.default_organization_id).where(UserProfile.user_id == user_id_str)
    )
    raw_profile = result.scalar_one_or_none()
    if raw_profile:
        raw_profile = str(raw_profile).strip() or None

    if raw_profile:
        svc = OrganizationService(session)
        if await svc.check_user_permission(current_user.id, raw_profile, required_roles=None):
            return raw_profile

    return personal
