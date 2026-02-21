"""
Redis session store – per doc: Session management with Redis.
Stores user sessions for revocation and expiry tracking.
"""

import json
import logging
from typing import Optional

from app.config import settings

logger = logging.getLogger(__name__)

_redis_client = None
SESSION_PREFIX = "gem:session:"
DEFAULT_TTL = 30 * 60  # 30 min


def _get_redis():
    global _redis_client
    if _redis_client is None:
        try:
            import redis
            _redis_client = redis.from_url(settings.redis_url, decode_responses=True)
            _redis_client.ping()
        except Exception as e:
            logger.warning(f"Redis not available for session store: {e}")
            _redis_client = False
    return _redis_client if _redis_client else None


def set_session(session_id: str, user_id: str, ttl: int = DEFAULT_TTL) -> bool:
    """Store session in Redis."""
    r = _get_redis()
    if not r:
        return False
    try:
        key = f"{SESSION_PREFIX}{session_id}"
        r.setex(key, ttl, json.dumps({"user_id": user_id}))
        return True
    except Exception as e:
        logger.warning(f"Session set failed: {e}")
        return False


def get_session(session_id: str) -> Optional[str]:
    """Get user_id from session. Returns None if expired or not found."""
    r = _get_redis()
    if not r:
        return None
    try:
        key = f"{SESSION_PREFIX}{session_id}"
        data = r.get(key)
        if data:
            return json.loads(data).get("user_id")
    except Exception as e:
        logger.warning(f"Session get failed: {e}")
    return None


def delete_session(session_id: str) -> bool:
    """Revoke session."""
    r = _get_redis()
    if not r:
        return False
    try:
        r.delete(f"{SESSION_PREFIX}{session_id}")
        return True
    except Exception:
        return False
