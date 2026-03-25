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
    """Register a user (if not already), login, and return API headers (Bearer only)."""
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


@pytest.fixture
def org_id(client, auth_headers):
    """Workspace id used by the API when the user has no default org (personal sandbox)."""
    r = client.get("/api/v1/users/me", headers=auth_headers)
    assert r.status_code == 200, r.text
    uid = r.json().get("id")
    return f"personal:{uid}" if uid else None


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


def _mongo_match_docs(docs, q):
    """Narrow filter for tests: _id, organization_ids, $and, top-level keys."""
    if not q:
        return list(docs)
    out = list(docs)
    if "_id" in q:
        want = q["_id"]
        out = [d for d in out if d.get("_id") == want]
    if "organization_ids" in q:
        oid = q["organization_ids"]
        out = [d for d in out if oid in (d.get("organization_ids") or [])]
    if "organization_id" in q:
        oid = q["organization_id"]
        out = [d for d in out if str(d.get("organization_id")) == str(oid)]
    if "$or" in q and isinstance(q["$or"], list):
        matched = []
        for d in out:
            if any(_mongo_match_docs([d], sub) for sub in q["$or"] if isinstance(sub, dict)):
                matched.append(d)
        out = matched
    if "$and" in q:
        for part in q["$and"]:
            out = _mongo_match_docs(out, part)
    return out


class MockAsyncCollection:
    """Minimal mock of a Motor collection with async methods."""

    def __init__(self, docs=None):
        self._docs = list(docs or [])

    async def count_documents(self, filter_dict=None):
        if not filter_dict:
            return len(self._docs)
        return len(_mongo_match_docs(self._docs, filter_dict))

    def find(self, filter_dict=None, *args, **kwargs):
        matched = _mongo_match_docs(self._docs, filter_dict or {})
        return MockAsyncCursor(matched)

    async def find_one(self, filter_dict=None, *args, **kwargs):
        matched = _mongo_match_docs(self._docs, filter_dict or {})
        if matched:
            return matched[0]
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
        docs = list(self._docs)
        for stage in pipeline or []:
            if not isinstance(stage, dict):
                continue
            if "$match" in stage:
                docs = _mongo_match_docs(docs, stage["$match"])
            elif "$sort" in stage:
                key = next(iter(stage["$sort"]), "scraped_at")
                rev = stage["$sort"].get(key, -1) < 0
                docs = sorted(docs, key=lambda d: d.get(key) or 0, reverse=rev)
            elif "$limit" in stage:
                docs = docs[: int(stage["$limit"])]
        return MockAsyncCursor(docs)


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
