"""
Tests for template CRUD endpoints with mocked service layer.

Run with: cd backend && TESTING=1 pytest tests/test_api_templates.py -v
"""

from datetime import datetime, timezone
from unittest.mock import patch
from bson import ObjectId
from fastapi.testclient import TestClient


SAMPLE_OID = ObjectId()
SAMPLE_TEMPLATE = {
    "id": str(SAMPLE_OID),
    "name": "Standard Technical Bid",
    "type": "technical_bid",
    "sections": ["Executive Summary", "Technical Approach", "Pricing"],
    "created_at": datetime.now(timezone.utc).isoformat(),
    "updated_at": datetime.now(timezone.utc).isoformat(),
}


# ---------------------------------------------------------------------------
# Auth checks (all endpoints now require auth)
# ---------------------------------------------------------------------------


def test_template_list_requires_auth(client: TestClient):
    assert client.get("/api/v1/templates").status_code == 401


def test_template_get_requires_auth(client: TestClient):
    assert client.get(f"/api/v1/templates/{SAMPLE_OID}").status_code == 401


def test_template_create_requires_auth(client: TestClient):
    r = client.post("/api/v1/templates", json={"name": "T", "type": "compliance", "sections": []})
    assert r.status_code == 401


def test_template_update_requires_auth(client: TestClient):
    r = client.put(f"/api/v1/templates/{SAMPLE_OID}", json={"name": "Updated"})
    assert r.status_code == 401


def test_template_delete_requires_auth(client: TestClient):
    r = client.delete(f"/api/v1/templates/{SAMPLE_OID}")
    assert r.status_code == 401


# ---------------------------------------------------------------------------
# Validation
# ---------------------------------------------------------------------------


def test_template_create_invalid_type(client: TestClient, auth_headers):
    r = client.post(
        "/api/v1/templates",
        json={"name": "Test", "type": "invalid_type", "sections": []},
        headers=auth_headers,
    )
    assert r.status_code == 422


def test_template_create_missing_name(client: TestClient, auth_headers):
    r = client.post(
        "/api/v1/templates",
        json={"type": "compliance", "sections": []},
        headers=auth_headers,
    )
    assert r.status_code == 422


# ---------------------------------------------------------------------------
# Success paths (patching the service functions used by the route handlers)
# ---------------------------------------------------------------------------


@patch("app.api.v1.templates.list_templates")
def test_templates_list_success(mock_list, client: TestClient, auth_headers):
    mock_list.return_value = [SAMPLE_TEMPLATE]
    r = client.get("/api/v1/templates", headers=auth_headers)
    assert r.status_code == 200
    body = r.json()
    assert body["success"] is True
    assert len(body["data"]) == 1
    assert body["data"][0]["name"] == "Standard Technical Bid"


@patch("app.api.v1.templates.list_templates")
def test_templates_list_empty(mock_list, client: TestClient, auth_headers):
    mock_list.return_value = []
    r = client.get("/api/v1/templates", headers=auth_headers)
    assert r.status_code == 200
    assert r.json()["data"] == []


@patch("app.api.v1.templates.get_template")
def test_template_get_success(mock_get, client: TestClient, auth_headers):
    mock_get.return_value = SAMPLE_TEMPLATE
    r = client.get(f"/api/v1/templates/{SAMPLE_OID}", headers=auth_headers)
    assert r.status_code == 200
    assert r.json()["data"]["name"] == "Standard Technical Bid"


@patch("app.api.v1.templates.get_template")
def test_template_get_not_found(mock_get, client: TestClient, auth_headers):
    mock_get.return_value = None
    r = client.get(f"/api/v1/templates/{ObjectId()}", headers=auth_headers)
    assert r.status_code == 404


@patch("app.api.v1.templates.create_template")
def test_template_create_success(mock_create, client: TestClient, auth_headers):
    mock_create.return_value = SAMPLE_TEMPLATE
    r = client.post(
        "/api/v1/templates",
        json={"name": "Standard Technical Bid", "type": "technical_bid", "sections": ["Intro"]},
        headers=auth_headers,
    )
    assert r.status_code == 201
    body = r.json()
    assert body["success"] is True
    assert body["data"]["name"] == "Standard Technical Bid"


@patch("app.api.v1.templates.update_template")
def test_template_update_success(mock_update, client: TestClient, auth_headers):
    updated = {**SAMPLE_TEMPLATE, "name": "Updated Name"}
    mock_update.return_value = updated
    r = client.put(
        f"/api/v1/templates/{SAMPLE_OID}",
        json={"name": "Updated Name"},
        headers=auth_headers,
    )
    assert r.status_code == 200
    assert r.json()["data"]["name"] == "Updated Name"


@patch("app.api.v1.templates.update_template")
def test_template_update_not_found(mock_update, client: TestClient, auth_headers):
    mock_update.return_value = None
    r = client.put(
        f"/api/v1/templates/{ObjectId()}",
        json={"name": "Nope"},
        headers=auth_headers,
    )
    assert r.status_code == 404


@patch("app.api.v1.templates.delete_template")
def test_template_delete_success(mock_delete, client: TestClient, auth_headers):
    mock_delete.return_value = True
    r = client.delete(f"/api/v1/templates/{SAMPLE_OID}", headers=auth_headers)
    assert r.status_code == 200
    assert r.json()["success"] is True


@patch("app.api.v1.templates.delete_template")
def test_template_delete_not_found(mock_delete, client: TestClient, auth_headers):
    mock_delete.return_value = False
    r = client.delete(f"/api/v1/templates/{ObjectId()}", headers=auth_headers)
    assert r.status_code == 404
