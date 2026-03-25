"""Phase 4/6: Analytics and Market Intelligence API."""

from typing import Any, Dict, List

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field

from app.api.v1.auth import current_active_user
from app.api.deps.organization import get_active_organization_id
from app.models.user import User
from app.config import settings
from app.rate_limit import check_ai_rate_limit
from app.services.analytics_service import (
    get_bid_statistics,
    get_category_insights,
    get_dashboard_combined,
    get_dashboard_trends,
    get_recent_activity,
    get_win_loss_summary,
    get_financial_summary,
    get_market_analysis,
    get_top_competitors,
)
from app.services.dashboard_chart_reset_service import (
    save_chart_reset,
    list_chart_resets,
    clear_chart_resets,
)

router = APIRouter(prefix="/analytics", tags=["Analytics"])


class DashboardChartResetBody(BaseModel):
    """Snapshot payload from the dashboard when user resets charts."""

    stats: Dict[str, Any] = Field(default_factory=dict)


@router.get("/dashboard")
async def get_dashboard(
    current_user: User = Depends(current_active_user),
    active_org_id: str = Depends(get_active_organization_id),
) -> Dict[str, Any]:
    """Phase 4: Dashboard summary – total bids, recent activity, category insights, trends for charts."""
    return await get_dashboard_combined(active_org_id)


@router.get("/bid-statistics")
async def bid_statistics(
    current_user: User = Depends(current_active_user),
    active_org_id: str = Depends(get_active_organization_id),
) -> Dict[str, Any]:
    """Bid counts: total, last 7 days, analyzed, by compliance status."""
    return await get_bid_statistics(active_org_id)


@router.get("/category-insights")
async def category_insights(
    current_user: User = Depends(current_active_user),
    active_org_id: str = Depends(get_active_organization_id),
) -> List[Dict[str, Any]]:
    """Bids grouped by keyword/category."""
    return await get_category_insights(active_org_id)


@router.get("/recent-activity")
async def recent_activity(
    limit: int = 10,
    current_user: User = Depends(current_active_user),
    active_org_id: str = Depends(get_active_organization_id),
) -> List[Dict[str, Any]]:
    """Recently scraped bids."""
    return await get_recent_activity(limit=limit, organization_id=active_org_id)


# ---------- Phase 6: Win/loss, financial, market analysis ----------


@router.get("/win-loss")
async def win_loss(
    current_user: User = Depends(current_active_user),
    active_org_id: str = Depends(get_active_organization_id),
) -> Dict[str, Any]:
    """Win/loss summary from response outcomes."""
    return await get_win_loss_summary(active_org_id)


@router.get("/financial")
async def financial_summary(
    current_user: User = Depends(current_active_user),
    active_org_id: str = Depends(get_active_organization_id),
) -> Dict[str, Any]:
    """Financial summary from finalized response pricing."""
    return await get_financial_summary(active_org_id)


@router.get("/market-analysis")
async def market_analysis(
    request: Request,
    current_user: User = Depends(current_active_user),
    active_org_id: str = Depends(get_active_organization_id),
) -> Dict[str, Any]:
    """Market analysis (LLM summary). Rate-limited to protect AI billing."""
    client = request.client.host if request.client else "unknown"
    if not check_ai_rate_limit(client, "market-analysis"):
        raise HTTPException(status_code=429, detail="Too many requests. Try again in a minute.")
    return await get_market_analysis(
        organization_id=active_org_id,
        openai_api_key=settings.OPENAI_API_KEY or None,
    )


@router.get("/top-competitors")
async def top_competitors(
    limit: int = 10,
    current_user: User = Depends(current_active_user),
    active_org_id: str = Depends(get_active_organization_id),
) -> List[Dict[str, Any]]:
    """Top competitors / your performance by category from scraped bids + responses. Dynamic from DB."""
    return await get_top_competitors(limit=limit, organization_id=active_org_id)


# ---------- Dashboard chart reset reports (per user, MongoDB) ----------


@router.get("/dashboard/chart-resets")
async def get_dashboard_chart_resets(
    limit: int = 50,
    current_user: User = Depends(current_active_user),
    active_org_id: str = Depends(get_active_organization_id),
) -> Dict[str, Any]:
    """List saved chart reset snapshots for the current user (newest first)."""
    try:
        items = await list_chart_resets(str(current_user.id), active_org_id, limit=limit)
        return {"data": items}
    except Exception as e:
        raise HTTPException(status_code=503, detail=f"Could not load chart reports: {str(e)[:200]}")


@router.post("/dashboard/chart-resets")
async def post_dashboard_chart_reset(
    body: DashboardChartResetBody,
    current_user: User = Depends(current_active_user),
    active_org_id: str = Depends(get_active_organization_id),
) -> Dict[str, Any]:
    """Save a chart reset snapshot for the current user."""
    try:
        saved = await save_chart_reset(str(current_user.id), active_org_id, body.stats)
        return {"data": saved}
    except Exception as e:
        raise HTTPException(status_code=503, detail=f"Could not save chart report: {str(e)[:200]}")


@router.delete("/dashboard/chart-resets")
async def delete_dashboard_chart_resets(
    current_user: User = Depends(current_active_user),
    active_org_id: str = Depends(get_active_organization_id),
) -> Dict[str, Any]:
    """Clear all chart reset snapshots for the current user."""
    try:
        deleted = await clear_chart_resets(str(current_user.id), active_org_id)
        return {"deleted": deleted}
    except Exception as e:
        raise HTTPException(status_code=503, detail=f"Could not clear chart reports: {str(e)[:200]}")
