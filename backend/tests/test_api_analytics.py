"""
Tests for analytics endpoints with mocked service layer for success paths.

Run with: cd backend && TESTING=1 pytest tests/test_api_analytics.py -v
"""

from unittest.mock import patch, AsyncMock
from fastapi.testclient import TestClient


MOCK_STATS = {
    "total_bids": 42,
    "bids_last_7_days": 8,
    "analyzed_count": 15,
    "by_compliance_status": {"COMPLIANT": 10, "NOT_CHECKED": 5},
}

MOCK_INSIGHTS = [
    {"keyword": "laptop", "count": 20},
    {"keyword": "printer", "count": 12},
]

MOCK_RECENT = [
    {"bid_id": "abc123", "title": "Laptop Supply", "scraped_at": "2026-02-20T10:00:00", "analyzed": True},
]

MOCK_WIN_LOSS = {"won": 5, "lost": 3, "pending": 10, "total": 18}

MOCK_TRENDS = {
    "bids_over_time": [{"name": str(i), "value": i} for i in range(5)],
    "responses_over_time": [{"name": str(i), "value": 0} for i in range(5)],
    "due_over_time": [{"name": str(i), "value": 0} for i in range(5)],
}


# ---------------------------------------------------------------------------
# Auth checks
# ---------------------------------------------------------------------------


def test_dashboard_requires_auth(client: TestClient):
    assert client.get("/api/v1/analytics/dashboard").status_code == 401


def test_bid_statistics_requires_auth(client: TestClient):
    assert client.get("/api/v1/analytics/bid-statistics").status_code == 401


def test_category_insights_requires_auth(client: TestClient):
    assert client.get("/api/v1/analytics/category-insights").status_code == 401


def test_recent_activity_requires_auth(client: TestClient):
    assert client.get("/api/v1/analytics/recent-activity").status_code == 401


def test_win_loss_requires_auth(client: TestClient):
    assert client.get("/api/v1/analytics/win-loss").status_code == 401


def test_market_analysis_requires_auth(client: TestClient):
    assert client.get("/api/v1/analytics/market-analysis").status_code == 401


def test_top_competitors_requires_auth(client: TestClient):
    assert client.get("/api/v1/analytics/top-competitors").status_code == 401


# ---------------------------------------------------------------------------
# Success paths
# ---------------------------------------------------------------------------


@patch("app.api.v1.analytics.get_dashboard_combined", new_callable=AsyncMock)
def test_dashboard_success(mock_combined, client: TestClient, auth_headers):
    mock_combined.return_value = {
        "statistics": MOCK_STATS,
        "category_insights": MOCK_INSIGHTS,
        "recent_activity": MOCK_RECENT,
        "trends": MOCK_TRENDS,
    }
    r = client.get("/api/v1/analytics/dashboard", headers=auth_headers)
    assert r.status_code == 200
    data = r.json()
    assert data["statistics"]["total_bids"] == 42
    assert len(data["category_insights"]) == 2
    assert len(data["recent_activity"]) == 1


@patch("app.api.v1.analytics.get_bid_statistics", return_value=MOCK_STATS)
def test_bid_statistics_success(mock_fn, client: TestClient, auth_headers):
    r = client.get("/api/v1/analytics/bid-statistics", headers=auth_headers)
    assert r.status_code == 200
    data = r.json()
    assert data["total_bids"] == 42
    assert data["bids_last_7_days"] == 8


@patch("app.api.v1.analytics.get_category_insights", return_value=MOCK_INSIGHTS)
def test_category_insights_success(mock_fn, client: TestClient, auth_headers):
    r = client.get("/api/v1/analytics/category-insights", headers=auth_headers)
    assert r.status_code == 200
    data = r.json()
    assert len(data) == 2
    assert data[0]["keyword"] == "laptop"


@patch("app.api.v1.analytics.get_recent_activity", return_value=MOCK_RECENT)
def test_recent_activity_success(mock_fn, client: TestClient, auth_headers):
    r = client.get("/api/v1/analytics/recent-activity", headers=auth_headers)
    assert r.status_code == 200
    data = r.json()
    assert len(data) == 1
    assert data[0]["title"] == "Laptop Supply"


@patch("app.api.v1.analytics.get_win_loss_summary", return_value=MOCK_WIN_LOSS)
def test_win_loss_success(mock_fn, client: TestClient, auth_headers):
    r = client.get("/api/v1/analytics/win-loss", headers=auth_headers)
    assert r.status_code == 200
    data = r.json()
    assert data["won"] == 5
    assert data["total"] == 18


@patch("app.api.v1.analytics.get_top_competitors", return_value=[{"category": "IT", "competitor": "Acme", "bids": 10}])
def test_top_competitors_success(mock_fn, client: TestClient, auth_headers):
    r = client.get("/api/v1/analytics/top-competitors", headers=auth_headers)
    assert r.status_code == 200
    data = r.json()
    assert len(data) == 1
    assert data[0]["category"] == "IT"


@patch("app.api.v1.analytics.get_financial_summary", return_value={"total_value": 1000000, "avg_value": 50000})
def test_financial_summary_success(mock_fn, client: TestClient, auth_headers):
    r = client.get("/api/v1/analytics/financial", headers=auth_headers)
    assert r.status_code == 200
    data = r.json()
    assert data["total_value"] == 1000000


# ---------------------------------------------------------------------------
# Dashboard chart reset reports
# ---------------------------------------------------------------------------


def test_chart_resets_requires_auth(client: TestClient):
    assert client.get("/api/v1/analytics/dashboard/chart-resets").status_code == 401
    assert client.post("/api/v1/analytics/dashboard/chart-resets", json={"stats": {}}).status_code == 401
    assert client.delete("/api/v1/analytics/dashboard/chart-resets").status_code == 401


@patch("app.api.v1.analytics.list_chart_resets", new_callable=AsyncMock)
def test_chart_resets_list_success(mock_list, client: TestClient, auth_headers):
    mock_list.return_value = [
        {"id": "abc", "at": "2026-03-25T12:00:00+00:00", "stats": {"totalBids": 5}},
    ]
    r = client.get("/api/v1/analytics/dashboard/chart-resets", headers=auth_headers)
    assert r.status_code == 200
    data = r.json()
    assert len(data["data"]) == 1
    assert data["data"][0]["stats"]["totalBids"] == 5


@patch("app.api.v1.analytics.save_chart_reset", new_callable=AsyncMock)
def test_chart_resets_post_success(mock_save, client: TestClient, auth_headers):
    mock_save.return_value = {"id": "x", "at": "2026-01-01T00:00:00+00:00", "stats": {"a": 1}}
    r = client.post(
        "/api/v1/analytics/dashboard/chart-resets",
        json={"stats": {"a": 1}},
        headers=auth_headers,
    )
    assert r.status_code == 200
    assert r.json()["data"]["stats"]["a"] == 1


@patch("app.api.v1.analytics.clear_chart_resets", new_callable=AsyncMock)
def test_chart_resets_delete_success(mock_clear, client: TestClient, auth_headers):
    mock_clear.return_value = 3
    r = client.delete("/api/v1/analytics/dashboard/chart-resets", headers=auth_headers)
    assert r.status_code == 200
    assert r.json()["deleted"] == 3


@patch("app.api.v1.analytics.list_chart_resets", new_callable=AsyncMock)
def test_chart_resets_list_error_returns_503(mock_list, client: TestClient, auth_headers):
    mock_list.side_effect = RuntimeError("mongo down")
    r = client.get("/api/v1/analytics/dashboard/chart-resets", headers=auth_headers)
    assert r.status_code == 503
