"""Redis JSON cache for read-heavy API responses (optional — no-op if Redis unavailable)."""

import asyncio
import json
import logging
from typing import Any, Optional

from app.config import settings

logger = logging.getLogger(__name__)

_redis = None

DASHBOARD_CACHE_KEY = "gem:analytics:dashboard:v1"


def dashboard_cache_key_for_org(organization_id: str) -> str:
    return f"{DASHBOARD_CACHE_KEY}:{organization_id}"


def _client():
    global _redis
    if _redis is None:
        try:
            import redis

            _redis = redis.from_url(settings.redis_url, decode_responses=True)
            _redis.ping()
        except Exception as e:
            logger.debug("Redis cache unavailable: %s", e)
            _redis = False
    return _redis if _redis else None


def cache_get_json_sync(key: str) -> Optional[Any]:
    r = _client()
    if not r:
        return None
    try:
        raw = r.get(key)
        if raw:
            return json.loads(raw)
    except Exception as e:
        logger.debug("cache get %s: %s", key, e)
    return None


def cache_set_json_sync(key: str, value: Any, ttl_seconds: int) -> None:
    r = _client()
    if not r:
        return
    try:
        r.setex(key, ttl_seconds, json.dumps(value, default=str))
    except Exception as e:
        logger.debug("cache set %s: %s", key, e)


def cache_delete_sync(key: str) -> None:
    r = _client()
    if not r:
        return
    try:
        r.delete(key)
    except Exception:
        pass


def invalidate_dashboard_cache_sync(organization_id: Optional[str] = None) -> None:
    if organization_id:
        cache_delete_sync(dashboard_cache_key_for_org(organization_id))
    cache_delete_sync(DASHBOARD_CACHE_KEY)


async def cache_get_json(key: str) -> Optional[Any]:
    return await asyncio.to_thread(cache_get_json_sync, key)


async def cache_set_json(key: str, value: Any, ttl_seconds: int) -> None:
    await asyncio.to_thread(cache_set_json_sync, key, value, ttl_seconds)


async def invalidate_dashboard_cache(organization_id: Optional[str] = None) -> None:
    await asyncio.to_thread(invalidate_dashboard_cache_sync, organization_id)
