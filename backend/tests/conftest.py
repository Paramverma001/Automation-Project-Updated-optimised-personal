"""
Pytest configuration and fixtures for API tests.

Set TESTING=1 and required env vars before importing app so the app uses
in-memory SQLite instead of MySQL. No MongoDB is used during tests.
"""

import os
import sys
from unittest.mock import AsyncMock, MagicMock, patch

os.environ["TESTING"] = "1"
os.environ.setdefault("SECRET_KEY", "test-secret-key-for-pytest")
os.environ.setdefault("JWT_SECRET_KEY", "test-jwt-secret-for-pytest")
os.environ.setdefault("MYSQL_PASSWORD", "test")

import pytest
from fastapi.testclient import TestClient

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
    r = client.post(
        "/api/v1/auth/login",
        data={"username": email, "password": password},
        headers={"Content-Type": "application/x-www-form-urlencoded"},
    )
    if r.status_code != 200:
        client.post("/api/v1/auth/register", json={"email": email, "password": password})
        r = client.post(
            "/api/v1/auth/login",
            data={"username": email, "password": password},
            headers={"Content-Type": "application/x-www-form-urlencoded"},
        )
    assert r.status_code == 200, r.text
    token = r.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


class MockAsyncCursor:
    """Simulates a Motor async cursor for .find(), .aggregate(), etc."""

    def __init__(self, docs=None):
        self._docs = list(docs or [])
        self._idx = 0
        self._sort_field = None
        self._skip = 0
        self._limit = None

    def sort(self, *args, **kwargs):
        return self

    def skip(self, n):
        self._skip = n
        return self

    def limit(self, n):
        self._limit = n
        return self

    def __aiter__(self):
        self._idx = 0
        return self

    async def __anext__(self):
        if self._idx >= len(self._docs):
            raise StopAsyncIteration
        doc = self._docs[self._idx]
        self._idx += 1
        return doc


class MockAsyncCollection:
    """Minimal mock of a Motor collection with async methods."""

    def __init__(self, docs=None):
        self._docs = list(docs or [])

    async def count_documents(self, filter_dict=None):
        return len(self._docs)

    def find(self, filter_dict=None, *args, **kwargs):
        return MockAsyncCursor(self._docs)

    async def find_one(self, filter_dict=None, *args, **kwargs):
        if self._docs:
            return self._docs[0]
        return None

    async def find_one_and_update(self, filter_dict=None, update=None, **kwargs):
        if self._docs:
            return self._docs[0]
        return None

    async def insert_one(self, doc):
        from bson import ObjectId
        mock_result = MagicMock()
        mock_result.inserted_id = ObjectId()
        self._docs.append(doc)
        return mock_result

    async def update_one(self, filter_dict, update, **kwargs):
        mock_result = MagicMock()
        mock_result.modified_count = 1
        return mock_result

    async def update_many(self, filter_dict, update, **kwargs):
        mock_result = MagicMock()
        mock_result.modified_count = len(self._docs)
        return mock_result

    async def delete_one(self, filter_dict):
        mock_result = MagicMock()
        mock_result.deleted_count = 1 if self._docs else 0
        return mock_result

    def aggregate(self, pipeline):
        return MockAsyncCursor(self._docs)


@pytest.fixture
def mock_mongo():
    """Patch MongoDB.get_collection to return a configurable MockAsyncCollection.

    Usage:
        def test_something(client, auth_headers, mock_mongo):
            mock_mongo.set_docs([{"_id": ..., "title": "..."}])
            r = client.get("/api/v1/bids", headers=auth_headers)
    """

    class MongoHelper:
        def __init__(self):
            self._collections = {}
            self._default_docs = []
            self._patcher = patch("app.database.MongoDB.get_collection")
            self._mock = self._patcher.start()
            self._mock.side_effect = self._get_collection

        def _get_collection(self, name):
            if name not in self._collections:
                self._collections[name] = MockAsyncCollection(list(self._default_docs))
            return self._collections[name]

        def set_docs(self, docs, collection=None):
            """Set documents for a specific collection (or all future collections)."""
            if collection:
                self._collections[collection] = MockAsyncCollection(docs)
            else:
                self._default_docs = docs
                for coll in self._collections.values():
                    coll._docs = list(docs)

        def stop(self):
            self._patcher.stop()

    helper = MongoHelper()
    yield helper
    helper.stop()
