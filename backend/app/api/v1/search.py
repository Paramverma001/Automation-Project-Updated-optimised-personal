"""Global search API – search across bids, responses, organizations, templates."""

from fastapi import APIRouter, Depends, Query

from app.api.v1.auth import current_active_user
from app.api.deps.organization import get_active_organization_id
from app.models.user import User
from app.database import get_async_session
from sqlalchemy.ext.asyncio import AsyncSession
from app.services.search_service import global_search

router = APIRouter(prefix="/search", tags=["Search"])


@router.get("")
async def search(
    q: str = Query("", description="Search query"),
    current_user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    active_org_id: str = Depends(get_active_organization_id),
):
    """Global search across bids, responses, organizations, templates, and quick links."""
    user_id = str(current_user.id) if current_user.id else ""
    result = await global_search(
        q=q,
        user_id=user_id,
        organization_id=active_org_id,
        session=session,
    )
    return result
