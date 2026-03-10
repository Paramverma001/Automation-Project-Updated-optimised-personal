"""
Phase 3: Vector embeddings via Qdrant for bid similarity search.
Embeds bid text (title + requirements) using OpenAI text-embedding-3-small,
stores vectors in Qdrant, and retrieves nearest neighbors.
"""

import logging
from typing import Any, Dict, List, Optional

from app.config import settings

logger = logging.getLogger(__name__)

COLLECTION_NAME = "bid_embeddings"
EMBEDDING_MODEL = "text-embedding-3-small"
EMBEDDING_DIM = 1536

_qdrant_client = None


def _get_qdrant():
    """Lazy-init Qdrant client. Returns None if unavailable."""
    global _qdrant_client
    if _qdrant_client is not None:
        return _qdrant_client
    try:
        from qdrant_client import QdrantClient
        _qdrant_client = QdrantClient(host=settings.QDRANT_HOST, port=settings.QDRANT_PORT, timeout=5)
        _qdrant_client.get_collections()
        return _qdrant_client
    except Exception as e:
        logger.warning("Qdrant unavailable (%s). Similarity search disabled.", e)
        _qdrant_client = None
        return None


def _get_openai():
    """Return OpenAI client if API key is configured."""
    if not settings.OPENAI_API_KEY:
        return None
    try:
        import openai
        return openai.OpenAI(api_key=settings.OPENAI_API_KEY)
    except Exception:
        return None


def ensure_collection():
    """Create the Qdrant collection if it doesn't exist."""
    client = _get_qdrant()
    if not client:
        return
    try:
        from qdrant_client.models import Distance, VectorParams
        existing = [c.name for c in client.get_collections().collections]
        if COLLECTION_NAME not in existing:
            client.create_collection(
                collection_name=COLLECTION_NAME,
                vectors_config=VectorParams(size=EMBEDDING_DIM, distance=Distance.COSINE),
            )
            logger.info("Created Qdrant collection '%s'", COLLECTION_NAME)
    except Exception as e:
        logger.warning("Failed to ensure Qdrant collection: %s", e)


def _generate_embedding(text: str) -> Optional[List[float]]:
    """Generate embedding via OpenAI. Returns None on failure."""
    oai = _get_openai()
    if not oai:
        return None
    try:
        clean = text[:8000].strip()
        if not clean:
            return None
        resp = oai.embeddings.create(input=[clean], model=EMBEDDING_MODEL)
        return resp.data[0].embedding
    except Exception as e:
        logger.debug("Embedding generation failed: %s", e)
        return None


def _build_bid_text(bid: Dict[str, Any]) -> str:
    """Combine bid fields into a single string for embedding."""
    parts = []
    title = bid.get("title") or bid.get("bid_title") or bid.get("tender_title") or ""
    if title:
        parts.append(title)
    category = bid.get("category") or bid.get("bid_category") or ""
    if category:
        parts.append(category)
    analysis = bid.get("ai_analysis") or {}
    reqs = analysis.get("key_requirements") or []
    if reqs:
        parts.append(". ".join(str(r) for r in reqs[:20]))
    pdf_text = bid.get("pdf_extracted_text") or ""
    if pdf_text:
        parts.append(pdf_text[:2000])
    return " | ".join(parts)


def upsert_bid_embedding(bid_id: str, bid: Dict[str, Any]) -> bool:
    """Generate embedding for a bid and upsert into Qdrant. Returns True on success."""
    client = _get_qdrant()
    if not client:
        return False
    text = _build_bid_text(bid)
    if not text.strip():
        return False
    vector = _generate_embedding(text)
    if not vector:
        return False
    try:
        from qdrant_client.models import PointStruct
        client.upsert(
            collection_name=COLLECTION_NAME,
            points=[PointStruct(id=bid_id, vector=vector, payload={"bid_id": bid_id})],
        )
        return True
    except Exception as e:
        logger.debug("Qdrant upsert failed for %s: %s", bid_id, e)
        return False


def find_similar_bids(bid_id: str, bid: Dict[str, Any], limit: int = 5) -> List[Dict[str, Any]]:
    """
    Find bids similar to the given bid. First tries to query by stored vector,
    falls back to generating a fresh embedding from bid text.
    Returns list of { bid_id, score }.
    """
    client = _get_qdrant()
    if not client:
        return []

    limit = max(1, min(limit, 20))

    try:
        results = client.query_points(
            collection_name=COLLECTION_NAME,
            query=bid_id,
            limit=limit + 1,
        )
        hits = [
            {"bid_id": p.payload.get("bid_id", ""), "score": round(p.score, 4)}
            for p in results.points
            if p.payload.get("bid_id") != bid_id
        ]
        if hits:
            return hits[:limit]
    except Exception:
        pass

    text = _build_bid_text(bid)
    vector = _generate_embedding(text)
    if not vector:
        return []
    try:
        results = client.query_points(
            collection_name=COLLECTION_NAME,
            query=vector,
            limit=limit + 1,
        )
        return [
            {"bid_id": p.payload.get("bid_id", ""), "score": round(p.score, 4)}
            for p in results.points
            if p.payload.get("bid_id") != bid_id
        ][:limit]
    except Exception as e:
        logger.debug("Qdrant similarity search failed: %s", e)
        return []
