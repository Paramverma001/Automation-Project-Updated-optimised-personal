"""
Tests for notification endpoints including preferences, with mocked MongoDB.

Run with: cd backend && TESTING=1 pytest tests/test_api_notifications.py -v
"""

from unittest.mock import patch, AsyncMock
from fastapi.testclient import TestClient


MOCK_NOTIFICATIONS_RESPONSE = {
    "data": [
        {
            "id": "abc123",
            "user_id": "user1",
            "title": "New bids found",
            "body": "5 new bids for laptop",
            "type": "alert",
            "read": False,
            "created_at": "2026-02-20T10:00:00",
        }
    ],
    "meta": {"total": 1, "skip": 0, "limit": 50},
}

MOCK_PREFERENCES = {
    "user_id": "user1",
    "in_app_notifications": True,
    "email_alerts_new_bids": True,
    "alert_keywords": ["laptop", "server"],
}


# ---------------------------------------------------------------------------
# Auth checks
# ---------------------------------------------------------------------------


def test_notifications_requires_auth(client: TestClient):
    assert client.get("/api/v1/notifications").status_code == 401


def test_unread_count_requires_auth(client: TestClient):
    assert client.get("/api/v1/notifications/unread-count").status_code == 401


def test_mark_all_read_requires_auth(client: TestClient):
    assert client.post("/api/v1/notifications/mark-all-read").status_code == 401


def test_preferences_get_requires_auth(client: TestClient):
    assert client.get("/api/v1/notifications/preferences").status_code == 401


def test_preferences_put_requires_auth(client: TestClient):
    r = client.put(
        "/api/v1/notifications/preferences",
        json={"in_app_notifications": True},
    )
    assert r.status_code == 401


def test_mark_read_requires_auth(client: TestClient):
    assert client.patch("/api/v1/notifications/abc123").status_code == 401


# ---------------------------------------------------------------------------
# Success paths
# ---------------------------------------------------------------------------


@patch("app.api.v1.notifications.list_notifications", return_value=MOCK_NOTIFICATIONS_RESPONSE)
def test_notifications_list_success(mock_fn, client: TestClient, auth_headers):
    r = client.get("/api/v1/notifications", headers=auth_headers)
    assert r.status_code == 200
    data = r.json()
    assert "data" in data
    assert data["meta"]["total"] == 1


@patch("app.api.v1.notifications.get_unread_count", return_value=3)
def test_unread_count_success(mock_fn, client: TestClient, auth_headers):
    r = client.get("/api/v1/notifications/unread-count", headers=auth_headers)
    assert r.status_code == 200
    assert r.json()["count"] == 3


@patch("app.api.v1.notifications.mark_all_read", return_value=5)
def test_mark_all_read_success(mock_fn, client: TestClient, auth_headers):
    r = client.post("/api/v1/notifications/mark-all-read", headers=auth_headers)
    assert r.status_code == 200
    assert r.json()["marked"] == 5


@patch("app.api.v1.notifications.svc_mark_read")
def test_mark_one_read_success(mock_fn, client: TestClient, auth_headers):
    mock_fn.return_value = {
        "id": "abc123",
        "title": "Test",
        "read": True,
        "read_at": "2026-02-20T12:00:00",
    }
    r = client.patch("/api/v1/notifications/abc123", headers=auth_headers)
    assert r.status_code == 200
    assert r.json()["data"]["read"] is True


@patch("app.api.v1.notifications.svc_mark_read", return_value=None)
def test_mark_one_read_not_found(mock_fn, client: TestClient, auth_headers):
    r = client.patch("/api/v1/notifications/nonexistent", headers=auth_headers)
    assert r.status_code == 404


@patch("app.services.alert_service.get_user_preferences", return_value=MOCK_PREFERENCES)
def test_preferences_get_success(mock_fn, client: TestClient, auth_headers):
    r = client.get("/api/v1/notifications/preferences", headers=auth_headers)
    assert r.status_code == 200
    data = r.json()
    assert data["in_app_notifications"] is True
    assert "laptop" in data["alert_keywords"]


@patch("app.services.alert_service.update_user_preferences")
def test_preferences_put_success(mock_fn, client: TestClient, auth_headers):
    updated = {**MOCK_PREFERENCES, "email_alerts_new_bids": False}
    mock_fn.return_value = updated
    r = client.put(
        "/api/v1/notifications/preferences",
        json={"email_alerts_new_bids": False},
        headers=auth_headers,
    )
    assert r.status_code == 200
    assert r.json()["email_alerts_new_bids"] is False


@patch("app.services.alert_service.update_user_preferences")
def test_preferences_put_keywords(mock_fn, client: TestClient, auth_headers):
    updated = {**MOCK_PREFERENCES, "alert_keywords": ["laptop", "UPS"]}
    mock_fn.return_value = updated
    r = client.put(
        "/api/v1/notifications/preferences",
        json={"alert_keywords": ["laptop", "UPS"]},
        headers=auth_headers,
    )
    assert r.status_code == 200
    data = r.json()
    assert "UPS" in data["alert_keywords"]
