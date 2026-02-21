"""Phase 4: Analytics / Market Intelligence API – per doc."""

from typing import Any, Dict, List

from fastapi import APIRouter, Depends

from app.api.v1.auth import current_active_user
from app.models.user import User
from app.services.analytics_service import (
    get_bid_statistics,
    get_category_insights,
    get_recent_activity,
)

router = APIRouter(prefix="/analytics", tags=["Analytics"])


@router.get("/dashboard")
async def get_dashboard(
    current_user: User = Depends(current_active_user),
) -> Dict[str, Any]:
    """Phase 4: Dashboard summary – total bids, recent activity, category insights."""
    stats = await get_bid_statistics()
    insights = await get_category_insights()
    recent = await get_recent_activity(limit=10)
    return {
        "statistics": stats,
        "category_insights": insights,
        "recent_activity": recent,
    }


@router.get("/bid-statistics")
async def bid_statistics(current_user: User = Depends(current_active_user)) -> Dict[str, Any]:
    """Bid counts: total, last 7 days, analyzed, by compliance status."""
    return await get_bid_statistics()


@router.get("/category-insights")
async def category_insights(current_user: User = Depends(current_active_user)) -> List[Dict[str, Any]]:
    """Bids grouped by keyword/category."""
    return await get_category_insights()


@router.get("/recent-activity")
async def recent_activity(
    limit: int = 10,
    current_user: User = Depends(current_active_user),
) -> List[Dict[str, Any]]:
    """Recently scraped bids."""
    return await get_recent_activity(limit=limit)
