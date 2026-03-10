"""
Unit tests for auth endpoints: register, login, /users/me.

Run with: cd backend && TESTING=1 pytest tests/test_api_auth.py -v
"""

import pytest
from fastapi.testclient import TestClient


def test_register_success(client: TestClient):
    """POST /api/v1/auth/register with valid email and password returns 201."""
    r = client.post(
        "/api/v1/auth/register",
        json={"email": "newuser@example.com", "password": "SecurePass123!"},
    )
    assert r.status_code == 201
    data = r.json()
    assert "id" in data
    assert data["email"] == "newuser@example.com"
    assert "hashed_password" not in data


def test_register_duplicate_email(client: TestClient):
    """Registering the same email twice returns 400."""
    payload = {"email": "dup@example.com", "password": "SecurePass123!"}
    client.post("/api/v1/auth/register", json=payload)
    r = client.post("/api/v1/auth/register", json=payload)
    assert r.status_code == 400


def test_login_success(client: TestClient):
    """POST /api/v1/auth/login with valid credentials returns 200 and token."""
    client.post(
        "/api/v1/auth/register",
        json={"email": "loginuser@example.com", "password": "SecurePass123!"},
    )
    r = client.post(
        "/api/v1/auth/login",
        data={"username": "loginuser@example.com", "password": "SecurePass123!"},
        headers={"Content-Type": "application/x-www-form-urlencoded"},
    )
    assert r.status_code == 200
    data = r.json()
    assert "access_token" in data
    assert data["token_type"] == "bearer"


def test_login_wrong_password(client: TestClient):
    """Login with wrong password returns 400."""
    client.post(
        "/api/v1/auth/register",
        json={"email": "wrongpw@example.com", "password": "SecurePass123!"},
    )
    r = client.post(
        "/api/v1/auth/login",
        data={"username": "wrongpw@example.com", "password": "WrongPassword"},
        headers={"Content-Type": "application/x-www-form-urlencoded"},
    )
    assert r.status_code == 400


def test_users_me_requires_auth(client: TestClient):
    """GET /api/v1/users/me without token returns 401."""
    r = client.get("/api/v1/users/me")
    assert r.status_code == 401


def test_users_me_success(client: TestClient, auth_headers):
    """GET /api/v1/users/me with valid token returns current user."""
    r = client.get("/api/v1/users/me", headers=auth_headers)
    assert r.status_code == 200
    data = r.json()
    assert data["email"] == "testuser@example.com"
    assert "id" in data
    assert "hashed_password" not in data


def test_users_me_invalid_token(client: TestClient):
    """GET /api/v1/users/me with invalid JWT returns 401."""
    r = client.get("/api/v1/users/me", headers={"Authorization": "Bearer invalid.token.here"})
    assert r.status_code == 401


def test_protected_route_with_valid_token(client: TestClient, auth_headers):
    """Accessing any auth-protected endpoint with valid token does not return 401."""
    r = client.get("/api/v1/organizations", headers=auth_headers)
    assert r.status_code != 401


def test_register_weak_password(client: TestClient):
    """Register with a very short password is rejected (400 or 422)."""
    r = client.post("/api/v1/auth/register", json={"email": "weak@example.com", "password": "ab"})
    assert r.status_code in (400, 422)


def test_login_nonexistent_user(client: TestClient):
    """Login with unregistered email is rejected (400 or 404)."""
    r = client.post(
        "/api/v1/auth/login",
        data={"username": "nobody@example.com", "password": "SomePass123!"},
        headers={"Content-Type": "application/x-www-form-urlencoded"},
    )
    assert r.status_code in (400, 404)
