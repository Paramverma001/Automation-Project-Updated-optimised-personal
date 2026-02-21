"""
GeM Scraper Agent – per doc Section 5.2.1.
Discovers bids from GeM, stores raw payloads, triggers analyzer.
"""

import logging
from typing import Any, Dict, List

from app.services.gem_bidplus_client import fetch_bids_from_gem, fetch_all_bids_paginated

logger = logging.getLogger(__name__)


async def run_scraper_agent(keyword: str = "", max_pages: int = 3) -> List[Dict[str, Any]]:
    """
    Scraper agent: fetch bids from GeM for keyword.
    Returns list of raw bid dicts (to be stored in MongoDB).
    """
    logger.info(f"Scraper agent: fetching bids for keyword={keyword!r}")
    bids = await fetch_all_bids_paginated(keyword=keyword, max_pages=max_pages)
    logger.info(f"Scraper agent: fetched {len(bids)} bids")
    return bids
