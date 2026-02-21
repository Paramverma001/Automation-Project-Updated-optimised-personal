"""
Celery app for scheduled GeM scraping (per doc: Module 3 - Scheduled crawling).
Runs hourly, fetches bids for configurable keywords, stores in MongoDB.
No session expiry: each run gets fresh Playwright session.
"""

from celery import Celery
from app.config import settings

celery_app = Celery(
    "gem_bids",
    broker=settings.redis_url,
    backend=settings.redis_url,
    include=["app.tasks.scrape_tasks"],
)
celery_app.conf.update(
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    timezone="UTC",
    enable_utc=True,
    beat_schedule={
        "scrape-gem-every-2h": {
            "task": "app.tasks.scrape_tasks.scrape_gem_scheduled",
            "schedule": 7200.0,  # every 2 hours
        },
    },
)
