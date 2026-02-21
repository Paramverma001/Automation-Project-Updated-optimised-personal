"""
Scheduled GeM scraping – per doc Module 3.
1. Full scrape (all ongoing bids, no keyword) – skip already extracted
2. Keyword scrape for configured keywords – merge, skip duplicates
Fresh Playwright session per run = no session expiry.
"""

import asyncio
import logging
from typing import List

from app.celery_app import celery_app
from app.services.gem_bidplus_client import fetch_all_bids_paginated
from app.services.bid_service import store_raw_bids
from app.database import MongoDB

logger = logging.getLogger(__name__)

DEFAULT_KEYWORDS = ["laptop", "computer", "UPS", "AC"]


async def _get_crawl_config_async() -> tuple:
    """Get keywords, max_pages, full_scrape_pages from crawl_config."""
    try:
        coll = MongoDB.get_collection("crawl_config")
        doc = await coll.find_one({"_id": "default"})
        if doc:
            return (
                doc.get("keywords", DEFAULT_KEYWORDS),
                doc.get("max_pages", 3),
                doc.get("full_scrape_pages", 10),
            )
    except Exception as e:
        logger.warning(f"Could not read crawl_config: {e}")
    return (DEFAULT_KEYWORDS, 3, 10)


def _get_crawl_config() -> tuple:
    return asyncio.run(_get_crawl_config_async())


@celery_app.task(bind=True, max_retries=3)
def scrape_gem_scheduled(self):
    """
    Scheduled task (runs every 2 hours).
    1. Full scrape: all ongoing bids (no keyword), skip existing
    2. Keyword scrape: configured keywords, merge and skip duplicates
    Frontend search = MongoDB only. Live fetch adds new data when user searches.
    """
    try:
        keywords, max_pages, full_pages = _get_crawl_config()
        total_stored = 0

        # 1. Full scrape – all ongoing bids, upsert (skip existing)
        try:
            bids = asyncio.run(fetch_all_bids_paginated(keyword="", max_pages=full_pages))
            ids = asyncio.run(store_raw_bids(bids, keyword="", skip_existing=True))
            total_stored += len(ids)
            logger.info(f"Scheduled full scrape: {len(ids)} bids (new/updated)")
        except Exception as e:
            logger.warning(f"Scheduled full scrape failed: {e}")

        # 2. Keyword scrape – merge, skip duplicates
        for keyword in keywords:
            if not keyword or not keyword.strip():
                continue
            try:
                bids = asyncio.run(fetch_all_bids_paginated(keyword=keyword.strip(), max_pages=max_pages))
                ids = asyncio.run(store_raw_bids(bids, keyword=keyword.strip(), skip_existing=True))
                total_stored += len(ids)
                logger.info(f"Scheduled crawl: keyword={keyword!r}, stored={len(ids)}")
            except Exception as e:
                logger.warning(f"Scheduled crawl failed for keyword={keyword!r}: {e}")

        return {"keywords": keywords, "stored": total_stored}
    except Exception as e:
        logger.error(f"Scheduled scrape failed: {e}")
        raise self.retry(exc=e, countdown=300)
