"""
Pytest configuration and fixtures for API tests.

Set TESTING=1 and required env vars before importing app so the app uses
in-memory SQLite instead of MySQL. No MongoDB is used during tests.
"""

import os
import sys

# Must set before any app import so config and DB use test settings
os.environ["TESTING"] = "1"
os.environ.setdefault("SECRET_KEY", "test-secret-key-for-pytest")
os.environ.setdefault("JWT_SECRET_KEY", "test-jwt-secret-for-pytest")
os.environ.setdefault("MYSQL_PASSWORD", "test")

import pytest
from fastapi.testclient import TestClient

# Import app after env is set
from app.main import app


@pytest.fixture(scope="module")
def client():
    """Return a test client for the FastAPI app (in-memory SQLite, no MongoDB)."""
    with TestClient(app) as c:
        yield c


@pytest.fixture
def auth_headers(client):
    """Register a user (if not already), login, and return headers with Bearer token."""
    email = "testuser@example.com"
    password = "TestPassword123!"
    # Try login first (idempotent: same user may exist from another test in same module)
    r = client.post(
        "/api/v1/auth/jwt/login",
        data={"username": email, "password": password},
        headers={"Content-Type": "application/x-www-form-urlencoded"},
    )
    if r.status_code != 200:
        # Register then login
        client.post("/api/v1/auth/register", json={"email": email, "password": password})
        r = client.post(
            "/api/v1/auth/jwt/login",
            data={"username": email, "password": password},
            headers={"Content-Type": "application/x-www-form-urlencoded"},
        )
    assert r.status_code == 200, r.text
    token = r.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}
