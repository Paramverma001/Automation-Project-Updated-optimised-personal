"""
Unit tests for organization endpoints: list, create, get, update, delete.

Run with: pytest backend/tests/test_api_organizations.py -v
"""

import pytest
from fastapi.testclient import TestClient


def test_organizations_list_requires_auth(client: TestClient):
    """GET /api/v1/organizations without token returns 401."""
    r = client.get("/api/v1/organizations")
    assert r.status_code == 401


def test_organizations_list_empty(client: TestClient, auth_headers):
    """GET /api/v1/organizations returns success and empty list for new user."""
    r = client.get("/api/v1/organizations", headers=auth_headers)
    assert r.status_code == 200
    data = r.json()
    assert data["success"] is True
    assert "data" in data
    assert isinstance(data["data"], list)


def test_organizations_create_success(client: TestClient, auth_headers):
    """POST /api/v1/organizations creates org and returns 201 with success wrapper."""
    r = client.post(
        "/api/v1/organizations",
        headers=auth_headers,
        json={
            "name": "Test Org Pvt Ltd",
            "organization_type": "PRIVATE",
            "country": "India",
        },
    )
    assert r.status_code == 201
    data = r.json()
    assert data["success"] is True
    assert "data" in data
    assert data["data"]["name"] == "Test Org Pvt Ltd"
    assert data["data"]["organization_type"] == "PRIVATE"
    assert "id" in data["data"]
    assert isinstance(data["data"]["id"], str)


def test_organizations_get_success(client: TestClient, auth_headers):
    """GET /api/v1/organizations/{id} returns org when user is member."""
    # Create org
    cr = client.post(
        "/api/v1/organizations",
        headers=auth_headers,
        json={"name": "Get Test Org", "organization_type": "PRIVATE", "country": "India"},
    )
    assert cr.status_code == 201
    org_id = cr.json()["data"]["id"]

    r = client.get(f"/api/v1/organizations/{org_id}", headers=auth_headers)
    assert r.status_code == 200
    data = r.json()
    assert data["success"] is True
    assert data["data"]["id"] == org_id
    assert data["data"]["name"] == "Get Test Org"


def test_organizations_get_404_unknown_id(client: TestClient, auth_headers):
    """GET /api/v1/organizations/{id} with unknown id returns 403 or 404."""
    r = client.get("/api/v1/organizations/unknown-org-id-12345", headers=auth_headers)
    assert r.status_code in (403, 404)


def test_organizations_update_success(client: TestClient, auth_headers):
    """PATCH /api/v1/organizations/{id} updates org (creator is OWNER)."""
    cr = client.post(
        "/api/v1/organizations",
        headers=auth_headers,
        json={"name": "Update Me", "organization_type": "PRIVATE", "country": "India"},
    )
    assert cr.status_code == 201
    org_id = cr.json()["data"]["id"]

    r = client.patch(
        f"/api/v1/organizations/{org_id}",
        headers=auth_headers,
        json={"name": "Updated Name"},
    )
    assert r.status_code == 200
    assert r.json()["data"]["name"] == "Updated Name"


def test_organizations_delete_success(client: TestClient, auth_headers):
    """DELETE /api/v1/organizations/{id} removes org (OWNER)."""
    cr = client.post(
        "/api/v1/organizations",
        headers=auth_headers,
        json={"name": "Delete Me", "organization_type": "PRIVATE", "country": "India"},
    )
    assert cr.status_code == 201
    org_id = cr.json()["data"]["id"]

    r = client.delete(f"/api/v1/organizations/{org_id}", headers=auth_headers)
    assert r.status_code == 200

    get_r = client.get(f"/api/v1/organizations/{org_id}", headers=auth_headers)
    assert get_r.status_code == 404
