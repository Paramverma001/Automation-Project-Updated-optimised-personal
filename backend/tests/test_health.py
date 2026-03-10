"""
Tests for health and root endpoints (no auth required).

Run with: cd backend && TESTING=1 pytest tests/test_health.py -v
"""

from fastapi.testclient import TestClient


def test_root(client: TestClient):
    """GET / returns API info."""
    r = client.get("/")
    assert r.status_code == 200
    data = r.json()
    assert "message" in data
    assert "version" in data


def test_health(client: TestClient):
    """GET /health returns healthy status."""
    r = client.get("/health")
    assert r.status_code == 200
    data = r.json()
    assert data["status"] == "healthy"


def test_health_detailed(client: TestClient):
    """GET /health/detailed returns services status."""
    r = client.get("/health/detailed")
    assert r.status_code == 200
    data = r.json()
    assert "services" in data
    assert "mysql" in data["services"]


def test_404_handler(client: TestClient):
    """GET /nonexistent returns JSON 404."""
    r = client.get("/api/v1/nonexistent")
    assert r.status_code == 404
