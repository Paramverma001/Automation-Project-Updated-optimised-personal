"""
Scheduled GeM scraping – per doc Module 3.
1. Full scrape (all ongoing bids, no keyword) – skip already extracted
2. Keyword scrape for configured keywords – merge, skip duplicates
Fresh Playwright session per run = no session expiry.
"""

import asyncio
import logging
from typing import List, Optional

from app.celery_app import celery_app
from app.services.gem_bidplus_client import fetch_all_bids_paginated
from app.services.bid_service import store_raw_bids
from app.database import MongoDB, async_session_maker
from app.services.organization_service import OrganizationService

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


async def _resolve_org_tags(explicit: Optional[List[str]]) -> Optional[List[str]]:
    if explicit is not None:
        return explicit if explicit else None
    async with async_session_maker() as session:
        svc = OrganizationService(session)
        ids = await svc.list_all_organization_ids()
        return ids or None


@celery_app.task(bind=True, max_retries=3)
def scrape_gem_scheduled(self, user_id: Optional[str] = None, organization_ids_to_tag: Optional[List[str]] = None):
    """
    Scheduled task (runs every 2 hours).
    1. Full scrape: all ongoing bids (no keyword), skip existing
    2. Keyword scrape: configured keywords, merge and skip duplicates
    Frontend search = MongoDB only. Live fetch adds new data when user searches.
    If user_id is provided (from crawl-now), that user gets a notification when done.
    """
    try:
        keywords, max_pages, full_pages = _get_crawl_config()
        org_tags = asyncio.run(_resolve_org_tags(organization_ids_to_tag))
        total_stored = 0

        # 1. Full scrape – all ongoing bids, upsert (skip existing)
        try:
            bids = asyncio.run(fetch_all_bids_paginated(keyword="", max_pages=full_pages))
            ids = asyncio.run(
                store_raw_bids(
                    bids,
                    keyword="",
                    skip_existing=True,
                    organization_ids_to_tag=org_tags,
                )
            )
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
                ids = asyncio.run(
                    store_raw_bids(
                        bids,
                        keyword=keyword.strip(),
                        skip_existing=True,
                        organization_ids_to_tag=org_tags,
                    )
                )
                total_stored += len(ids)
                logger.info(f"Scheduled crawl: keyword={keyword!r}, stored={len(ids)}")
            except Exception as e:
                logger.warning(f"Scheduled crawl failed for keyword={keyword!r}: {e}")

        # Notify user who triggered crawl-now
        if user_id:
            try:
                from app.services.notification_service import create_notification
                asyncio.run(create_notification(
                    user_id=user_id,
                    title="Crawl completed",
                    body=f"Scheduled crawl finished. {total_stored} bid(s) stored from keywords: {', '.join(keywords[:5])}{'…' if len(keywords) > 5 else ''}.",
                    notification_type="success",
                    link="/bids",
                ))
            except Exception as exc:
                logger.warning(f"Crawl completion notification failed: {exc}")

        return {"keywords": keywords, "stored": total_stored}
    except Exception as e:
        logger.error(f"Scheduled scrape failed: {e}")
        raise self.retry(exc=e, countdown=300)
