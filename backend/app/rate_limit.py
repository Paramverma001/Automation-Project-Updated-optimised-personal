"""
Rate limiting for AI and expensive endpoints. Uses in-memory store per process;
for multi-worker deployments use Redis-backed limiter (e.g. slowapi with Redis).
"""
import time
import threading
import logging
from collections import defaultdict
from typing import Dict, Tuple

logger = logging.getLogger(__name__)

_store: Dict[str, Tuple[int, float]] = defaultdict(lambda: (0, 0.0))
_lock = threading.Lock()

AI_LIMIT_PER_MINUTE = 20  # Allow Analyze all to run ~every 3s per bid
WINDOW_SECONDS = 60


def _key(identifier: str, path: str) -> str:
    return f"{identifier}:{path}"


def check_ai_rate_limit(identifier: str, path: str = "ai") -> bool:
    """
    Returns True if request is allowed, False if rate limit exceeded.
    Thread-safe: uses a lock to prevent race conditions on the counter.
    """
    key = _key(identifier, path)
    now = time.time()

    with _lock:
        count, start = _store[key]
        if now - start >= WINDOW_SECONDS:
            _store[key] = (1, now)
            return True
        if count >= AI_LIMIT_PER_MINUTE:
            return False
        _store[key] = (count + 1, start)
        return True
