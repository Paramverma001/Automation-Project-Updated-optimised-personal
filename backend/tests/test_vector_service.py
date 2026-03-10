"""
Tests for vector_service (Qdrant + embeddings).
Qdrant and OpenAI are mocked so tests run without external services.

Run with: cd backend && TESTING=1 pytest tests/test_vector_service.py -v
"""

from unittest.mock import patch, MagicMock
import pytest


SAMPLE_BID = {
    "title": "Supply of Laptops",
    "category": "IT Equipment",
    "ai_analysis": {"key_requirements": ["Intel i7", "16GB RAM"]},
    "pdf_extracted_text": "Technical specifications for laptop supply...",
}


# ---------------------------------------------------------------------------
# _build_bid_text
# ---------------------------------------------------------------------------


def test_build_bid_text():
    from app.services.vector_service import _build_bid_text
    text = _build_bid_text(SAMPLE_BID)
    assert "Supply of Laptops" in text
    assert "IT Equipment" in text
    assert "Intel i7" in text


def test_build_bid_text_empty():
    from app.services.vector_service import _build_bid_text
    assert _build_bid_text({}) == ""


def test_build_bid_text_partial():
    from app.services.vector_service import _build_bid_text
    text = _build_bid_text({"title": "Test Bid"})
    assert "Test Bid" in text


def test_build_bid_text_alternate_keys():
    """Covers bid_title and bid_category field names."""
    from app.services.vector_service import _build_bid_text
    bid = {"bid_title": "Server Supply", "bid_category": "Hardware"}
    text = _build_bid_text(bid)
    assert "Server Supply" in text
    assert "Hardware" in text


# ---------------------------------------------------------------------------
# _generate_embedding
# ---------------------------------------------------------------------------


@patch("app.services.vector_service._get_openai")
def test_generate_embedding_no_api_key(mock_oai):
    mock_oai.return_value = None
    from app.services.vector_service import _generate_embedding
    assert _generate_embedding("test text") is None


@patch("app.services.vector_service._get_openai")
def test_generate_embedding_success(mock_oai):
    mock_client = MagicMock()
    mock_resp = MagicMock()
    mock_resp.data = [MagicMock(embedding=[0.1] * 1536)]
    mock_client.embeddings.create.return_value = mock_resp
    mock_oai.return_value = mock_client

    from app.services.vector_service import _generate_embedding
    result = _generate_embedding("test text")
    assert result is not None
    assert len(result) == 1536


@patch("app.services.vector_service._get_openai")
def test_generate_embedding_empty_text(mock_oai):
    """Empty text should return None without calling API."""
    from app.services.vector_service import _generate_embedding
    assert _generate_embedding("") is None
    assert _generate_embedding("   ") is None


# ---------------------------------------------------------------------------
# ensure_collection
# ---------------------------------------------------------------------------


@patch("app.services.vector_service._get_qdrant")
def test_ensure_collection_no_qdrant(mock_qdrant):
    """When Qdrant is unavailable, ensure_collection returns gracefully."""
    mock_qdrant.return_value = None
    from app.services.vector_service import ensure_collection
    ensure_collection()


@patch("app.services.vector_service._get_qdrant")
def test_ensure_collection_already_exists(mock_qdrant):
    """When collection already exists, no create_collection call."""
    mock_client = MagicMock()
    mock_coll = MagicMock()
    mock_coll.name = "bid_embeddings"
    mock_client.get_collections.return_value = MagicMock(collections=[mock_coll])
    mock_qdrant.return_value = mock_client

    from app.services.vector_service import ensure_collection
    ensure_collection()
    mock_client.create_collection.assert_not_called()


@patch("app.services.vector_service._get_qdrant")
def test_ensure_collection_creates_new(mock_qdrant):
    """When collection doesn't exist, create_collection is called."""
    import sys
    from unittest.mock import MagicMock as MM
    mock_models = MM()
    mock_models.Distance.COSINE = "Cosine"
    mock_models.VectorParams = MM
    sys.modules["qdrant_client"] = MM()
    sys.modules["qdrant_client.models"] = mock_models
    try:
        mock_client = MM()
        existing_coll = MM()
        existing_coll.name = "other_collection"
        mock_client.get_collections.return_value = MM(collections=[existing_coll])
        mock_qdrant.return_value = mock_client
        from app.services.vector_service import ensure_collection
        ensure_collection()
        mock_client.create_collection.assert_called_once()
    finally:
        sys.modules.pop("qdrant_client", None)
        sys.modules.pop("qdrant_client.models", None)


# ---------------------------------------------------------------------------
# upsert_bid_embedding
# ---------------------------------------------------------------------------


@patch("app.services.vector_service._get_qdrant")
def test_upsert_no_qdrant(mock_qdrant):
    mock_qdrant.return_value = None
    from app.services.vector_service import upsert_bid_embedding
    assert upsert_bid_embedding("test_id", SAMPLE_BID) is False


def test_upsert_success():
    """upsert_bid_embedding succeeds with mocked Qdrant and embedding."""
    import sys
    from unittest.mock import MagicMock as MM

    mock_models = MM()
    mock_models.PointStruct = MM
    sys.modules.setdefault("qdrant_client", MM())
    sys.modules["qdrant_client.models"] = mock_models

    try:
        mock_client = MM()
        with patch("app.services.vector_service._get_qdrant", return_value=mock_client), \
             patch("app.services.vector_service._generate_embedding", return_value=[0.1] * 1536):
            from app.services.vector_service import upsert_bid_embedding
            result = upsert_bid_embedding("test_id", SAMPLE_BID)
            assert result is True
            mock_client.upsert.assert_called_once()
    finally:
        sys.modules.pop("qdrant_client.models", None)


@patch("app.services.vector_service._get_qdrant")
@patch("app.services.vector_service._generate_embedding")
def test_upsert_no_embedding(mock_embed, mock_qdrant):
    """When embedding generation fails, upsert returns False."""
    mock_embed.return_value = None
    mock_qdrant.return_value = MagicMock()

    from app.services.vector_service import upsert_bid_embedding
    assert upsert_bid_embedding("test_id", SAMPLE_BID) is False


def test_upsert_empty_bid():
    """Empty bid text should return False without calling Qdrant."""
    from app.services.vector_service import upsert_bid_embedding
    with patch("app.services.vector_service._get_qdrant") as mock_q:
        mock_q.return_value = MagicMock()
        assert upsert_bid_embedding("test_id", {}) is False


# ---------------------------------------------------------------------------
# find_similar_bids
# ---------------------------------------------------------------------------


@patch("app.services.vector_service._get_qdrant")
def test_find_similar_no_qdrant(mock_qdrant):
    mock_qdrant.return_value = None
    from app.services.vector_service import find_similar_bids
    assert find_similar_bids("test_id", SAMPLE_BID) == []


@patch("app.services.vector_service._get_qdrant")
def test_find_similar_success(mock_qdrant):
    """Successful similarity search returns bid IDs with scores."""
    mock_client = MagicMock()
    hit = MagicMock()
    hit.payload = {"bid_id": "other_bid_123"}
    hit.score = 0.95
    mock_client.query_points.return_value = MagicMock(points=[hit])
    mock_qdrant.return_value = mock_client

    from app.services.vector_service import find_similar_bids
    results = find_similar_bids("test_id", SAMPLE_BID, limit=5)
    assert len(results) == 1
    assert results[0]["bid_id"] == "other_bid_123"
    assert results[0]["score"] == 0.95


@patch("app.services.vector_service._generate_embedding")
@patch("app.services.vector_service._get_qdrant")
def test_find_similar_fallback_to_embedding(mock_qdrant, mock_embed):
    """When query_points by ID fails, falls back to embedding-based search."""
    mock_client = MagicMock()
    mock_client.query_points.side_effect = [
        Exception("not found"),
        MagicMock(points=[]),
    ]
    mock_qdrant.return_value = mock_client
    mock_embed.return_value = [0.1] * 1536

    from app.services.vector_service import find_similar_bids
    results = find_similar_bids("test_id", SAMPLE_BID)
    assert isinstance(results, list)
