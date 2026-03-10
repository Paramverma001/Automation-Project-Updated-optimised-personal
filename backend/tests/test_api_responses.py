"""
Tests for bid response endpoints with mocked MongoDB.

Run with: cd backend && TESTING=1 pytest tests/test_api_responses.py -v
"""

from datetime import datetime, timezone
from unittest.mock import patch, AsyncMock
from bson import ObjectId
from fastapi.testclient import TestClient


SAMPLE_BID_OID = ObjectId()
SAMPLE_RESPONSE_OID = ObjectId()

SAMPLE_BID_DOC = {
    "_id": SAMPLE_BID_OID,
    "id": str(SAMPLE_BID_OID),
    "title": "Supply of Laptops",
    "category": "IT Equipment",
    "scraped_at": datetime.now(timezone.utc),
}

SAMPLE_RESPONSE = {
    "id": str(SAMPLE_RESPONSE_OID),
    "bid_id": str(SAMPLE_BID_OID),
    "user_id": "user1",
    "status": "draft",
    "notes": "Initial response",
    "created_at": datetime.now(timezone.utc).isoformat(),
}


# ---------------------------------------------------------------------------
# Auth checks
# ---------------------------------------------------------------------------


def test_responses_list_requires_auth(client: TestClient):
    assert client.get("/api/v1/responses").status_code == 401


def test_response_get_requires_auth(client: TestClient):
    assert client.get(f"/api/v1/responses/{SAMPLE_RESPONSE_OID}").status_code == 401


def test_response_compliance_requires_auth(client: TestClient):
    assert client.post(f"/api/v1/responses/{SAMPLE_RESPONSE_OID}/check-compliance").status_code == 401


def test_response_vendor_quotes_requires_auth(client: TestClient):
    assert client.get(f"/api/v1/responses/{SAMPLE_RESPONSE_OID}/vendor-quotes").status_code == 401


def test_response_documents_requires_auth(client: TestClient):
    assert client.get(f"/api/v1/responses/{SAMPLE_RESPONSE_OID}/documents").status_code == 401


def test_create_response_requires_auth(client: TestClient):
    r = client.post(
        f"/api/v1/bids/{SAMPLE_BID_OID}/responses",
        json={"status": "draft", "notes": "test"},
    )
    assert r.status_code == 401


# ---------------------------------------------------------------------------
# Success paths
# ---------------------------------------------------------------------------


@patch("app.api.v1.bids.list_responses_for_bid", return_value=[SAMPLE_RESPONSE])
@patch("app.api.v1.bids.get_bid_by_id")
def test_bid_responses_list_success(mock_bid, mock_list, client: TestClient, auth_headers):
    mock_bid.return_value = SAMPLE_BID_DOC
    r = client.get(f"/api/v1/bids/{SAMPLE_BID_OID}/responses", headers=auth_headers)
    assert r.status_code == 200
    data = r.json()
    assert isinstance(data, list)
    assert len(data) == 1


@patch("app.api.v1.bids.create_notification", return_value={})
@patch("app.api.v1.bids.svc_create_response", return_value=SAMPLE_RESPONSE)
@patch("app.api.v1.bids.get_bid_by_id")
def test_create_response_success(mock_bid, mock_create, mock_notify, client: TestClient, auth_headers):
    mock_bid.return_value = SAMPLE_BID_DOC
    r = client.post(
        f"/api/v1/bids/{SAMPLE_BID_OID}/responses",
        json={"status": "draft", "notes": "My bid response"},
        headers=auth_headers,
    )
    assert r.status_code == 200
    assert "data" in r.json()


@patch("app.api.v1.bids.get_bid_by_id", return_value=None)
def test_create_response_bid_not_found(mock_bid, client: TestClient, auth_headers):
    r = client.post(
        f"/api/v1/bids/{ObjectId()}/responses",
        json={"status": "draft", "notes": "test"},
        headers=auth_headers,
    )
    assert r.status_code == 404


def test_response_get_nonexistent(client: TestClient, auth_headers, mock_mongo):
    mock_mongo.set_docs([], collection="responses")
    r = client.get(f"/api/v1/responses/{ObjectId()}", headers=auth_headers)
    assert r.status_code in (404, 500)
