"""Phase 4/6: Analytics and Market Intelligence API."""

from typing import Any, Dict, List

from fastapi import APIRouter, Depends, HTTPException, Request

from app.api.v1.auth import current_active_user
from app.models.user import User
from app.config import settings
from app.rate_limit import check_ai_rate_limit
from app.services.analytics_service import (
    get_bid_statistics,
    get_category_insights,
    get_dashboard_trends,
    get_recent_activity,
    get_win_loss_summary,
    get_financial_summary,
    get_market_analysis,
    get_top_competitors,
)

router = APIRouter(prefix="/analytics", tags=["Analytics"])


@router.get("/dashboard")
async def get_dashboard(
    current_user: User = Depends(current_active_user),
) -> Dict[str, Any]:
    """Phase 4: Dashboard summary – total bids, recent activity, category insights, trends for charts."""
    stats = await get_bid_statistics()
    insights = await get_category_insights()
    recent = await get_recent_activity(limit=10)
    trends = await get_dashboard_trends()
    return {
        "statistics": stats,
        "category_insights": insights,
        "recent_activity": recent,
        "trends": trends,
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


# ---------- Phase 6: Win/loss, financial, market analysis ----------


@router.get("/win-loss")
async def win_loss(current_user: User = Depends(current_active_user)) -> Dict[str, Any]:
    """Win/loss summary from response outcomes."""
    return await get_win_loss_summary()


@router.get("/financial")
async def financial_summary(current_user: User = Depends(current_active_user)) -> Dict[str, Any]:
    """Financial summary from finalized response pricing."""
    return await get_financial_summary()


@router.get("/market-analysis")
async def market_analysis(
    request: Request,
    current_user: User = Depends(current_active_user),
) -> Dict[str, Any]:
    """Market analysis (LLM summary). Rate-limited to protect AI billing."""
    client = request.client.host if request.client else "unknown"
    if not check_ai_rate_limit(client, "market-analysis"):
        raise HTTPException(status_code=429, detail="Too many requests. Try again in a minute.")
    return await get_market_analysis(openai_api_key=settings.OPENAI_API_KEY or None)


@router.get("/top-competitors")
async def top_competitors(
    limit: int = 10,
    current_user: User = Depends(current_active_user),
) -> List[Dict[str, Any]]:
    """Top competitors / your performance by category from scraped bids + responses. Dynamic from DB."""
    return await get_top_competitors(limit=limit)
