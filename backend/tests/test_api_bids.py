"""
Tests for bid-related endpoints with mocked MongoDB for success paths.

Run with: cd backend && TESTING=1 pytest tests/test_api_bids.py -v
"""

from datetime import datetime, timezone
from unittest.mock import AsyncMock, patch, MagicMock
from bson import ObjectId
from fastapi.testclient import TestClient


SAMPLE_OID = ObjectId()
SAMPLE_BID_DOC = {
    "_id": SAMPLE_OID,
    "id": str(SAMPLE_OID),
    "bid_number": "GEM/2026/B/001",
    "title": "Supply of Laptops",
    "category": "IT Equipment",
    "keyword_searched": "laptop",
    "estimated_value": 500000,
    "scraped_at": datetime.now(timezone.utc),
    "pdf_stored_path": "/storage/bids/sample.pdf",
    "ai_analysis": {
        "key_requirements": ["Intel i7", "16GB RAM", "512GB SSD"],
        "summary": "Laptop supply bid for government offices",
    },
    "compliance": {
        "status": "COMPLIANT",
        "eligibility_notes": ["Valid GST registration required"],
        "deviations": [],
    },
}


def _sample_bid(org_id):
    if org_id:
        return {**SAMPLE_BID_DOC, "organization_ids": [org_id]}
    return SAMPLE_BID_DOC


# ---------------------------------------------------------------------------
# Auth checks
# ---------------------------------------------------------------------------


def test_bids_requires_auth(client: TestClient):
    r = client.get("/api/v1/bids")
    assert r.status_code == 401


def test_bids_search_requires_auth(client: TestClient):
    r = client.post("/api/v1/bids/search", json={"keyword": "laptop"})
    assert r.status_code == 401


def test_bids_analyze_requires_auth(client: TestClient):
    r = client.post(f"/api/v1/bids/{SAMPLE_OID}/analyze")
    assert r.status_code == 401


def test_bids_export_docx_requires_auth(client: TestClient):
    r = client.get(f"/api/v1/bids/{SAMPLE_OID}/export-docx")
    assert r.status_code == 401


def test_bids_export_pdf_requires_auth(client: TestClient):
    r = client.get(f"/api/v1/bids/{SAMPLE_OID}/export-pdf")
    assert r.status_code == 401


def test_bids_similar_requires_auth(client: TestClient):
    r = client.get(f"/api/v1/bids/{SAMPLE_OID}/similar")
    assert r.status_code == 401


def test_bids_document_readiness_requires_auth(client: TestClient):
    r = client.get(f"/api/v1/bids/{SAMPLE_OID}/document-readiness")
    assert r.status_code == 401


def test_bids_decision_requires_auth(client: TestClient):
    r = client.post(f"/api/v1/bids/{SAMPLE_OID}/decision")
    assert r.status_code == 401


def test_crawl_config_requires_auth(client: TestClient):
    r = client.get("/api/v1/bids/crawl-config")
    assert r.status_code == 401


# ---------------------------------------------------------------------------
# Success paths with mocked MongoDB
# ---------------------------------------------------------------------------


def test_bids_list_success(client: TestClient, auth_headers, org_id, mock_mongo):
    mock_mongo.set_docs([_sample_bid(org_id)], collection="raw_bids")
    r = client.get("/api/v1/bids", headers=auth_headers)
    assert r.status_code == 200
    data = r.json()
    assert isinstance(data, list)


def test_bids_get_by_id_success(client: TestClient, auth_headers, org_id, mock_mongo):
    mock_mongo.set_docs([_sample_bid(org_id)], collection="raw_bids")
    r = client.get(f"/api/v1/bids/{SAMPLE_OID}", headers=auth_headers)
    assert r.status_code == 200
    data = r.json()
    assert data.get("title") or data.get("bid_number")


def test_bids_get_nonexistent(client: TestClient, auth_headers, mock_mongo):
    mock_mongo.set_docs([], collection="raw_bids")
    r = client.get(f"/api/v1/bids/{ObjectId()}", headers=auth_headers)
    assert r.status_code == 404


@patch("app.api.v1.bids.fetch_and_store_bids")
def test_bids_search_success(mock_fetch, client: TestClient, auth_headers, mock_mongo):
    mock_fetch.return_value = {"keyword": "laptop", "fetched": 5, "stored": 3, "analyzed": 0}
    r = client.post(
        "/api/v1/bids/search",
        json={"keyword": "laptop", "max_pages": 1},
        headers=auth_headers,
    )
    assert r.status_code == 200
    data = r.json()
    assert data["keyword"] == "laptop"
    assert data["stored"] == 3


@patch("app.services.vector_service.find_similar_bids", return_value=[])
def test_bids_similar_success(mock_vs, client: TestClient, auth_headers, org_id, mock_mongo):
    mock_mongo.set_docs([_sample_bid(org_id)], collection="raw_bids")
    r = client.get(f"/api/v1/bids/{SAMPLE_OID}/similar", headers=auth_headers)
    assert r.status_code == 200
    assert r.json() == []


def test_bids_similar_with_results(client: TestClient, auth_headers, org_id, mock_mongo):
    other_oid = ObjectId()
    base = _sample_bid(org_id)
    other_doc = {**base, "_id": other_oid, "id": str(other_oid), "title": "Another Laptop Bid"}
    mock_mongo.set_docs([base, other_doc], collection="raw_bids")

    similar_results = [{"bid_id": str(other_oid), "score": 0.92}]
    with patch("app.services.vector_service.find_similar_bids", return_value=similar_results):
        r = client.get(f"/api/v1/bids/{SAMPLE_OID}/similar", headers=auth_headers)
    assert r.status_code == 200


@patch("app.api.v1.bids.run_analyze_for_bid")
@patch("app.api.v1.bids.check_ai_rate_limit", return_value=True)
def test_bids_analyze_success(mock_rl, mock_analyze, client: TestClient, auth_headers, mock_mongo):
    mock_analyze.return_value = {
        "bid_id": str(SAMPLE_OID),
        "key_requirements": ["Intel i7"],
        "summary": "Test analysis",
    }
    r = client.post(f"/api/v1/bids/{SAMPLE_OID}/analyze", headers=auth_headers)
    assert r.status_code == 200
    data = r.json()
    assert "key_requirements" in data or "bid_id" in data


def test_bids_export_docx_success(client: TestClient, auth_headers, org_id, mock_mongo):
    mock_mongo.set_docs([_sample_bid(org_id)], collection="raw_bids")
    r = client.get(f"/api/v1/bids/{SAMPLE_OID}/export-docx", headers=auth_headers)
    assert r.status_code == 200
    assert "application" in r.headers.get("content-type", "")


def test_bids_export_pdf_success(client: TestClient, auth_headers, org_id, mock_mongo):
    mock_mongo.set_docs([_sample_bid(org_id)], collection="raw_bids")
    r = client.get(f"/api/v1/bids/{SAMPLE_OID}/export-pdf", headers=auth_headers)
    assert r.status_code == 200
    assert r.content[:4] == b"%PDF"


def test_bids_export_excel_success(client: TestClient, auth_headers, org_id, mock_mongo):
    mock_mongo.set_docs([_sample_bid(org_id)], collection="raw_bids")
    r = client.get(f"/api/v1/bids/{SAMPLE_OID}/export-excel", headers=auth_headers)
    assert r.status_code == 200
    assert len(r.content) > 0


def test_bids_compliance_checklist_success(client: TestClient, auth_headers, org_id, mock_mongo):
    mock_mongo.set_docs([_sample_bid(org_id)], collection="raw_bids")
    r = client.get(f"/api/v1/bids/{SAMPLE_OID}/compliance-checklist", headers=auth_headers)
    assert r.status_code == 200
    data = r.json()
    assert "status" in data


def test_bids_requirements_success(client: TestClient, auth_headers, org_id, mock_mongo):
    mock_mongo.set_docs([_sample_bid(org_id)], collection="raw_bids")
    r = client.get(f"/api/v1/bids/{SAMPLE_OID}/requirements", headers=auth_headers)
    assert r.status_code == 200
    data = r.json()
    assert "key_requirements" in data
    assert len(data["key_requirements"]) > 0


def test_bids_pdf_url_success(client: TestClient, auth_headers, org_id, mock_mongo):
    mock_mongo.set_docs([_sample_bid(org_id)], collection="raw_bids")
    r = client.get(f"/api/v1/bids/{SAMPLE_OID}/pdf-url", headers=auth_headers)
    assert r.status_code == 200
    assert "url" in r.json()
