"""
Live retail price signals for market comparison (bid detail + analytics).

There is no single free official API from Amazon, Flipkart, IndiaMART, and Snapdeal
for arbitrary product search. This module integrates:

1) SerpAPI Google Shopping — one key returns listings from many merchants (often includes
   Amazon.in, Flipkart, IndiaMART, Snapdeal, Paytm, Meesho, etc.). https://serpapi.com
2) Rainforest API (optional) — Amazon.in search results only. https://www.rainforestapi.com
3) MARKET_PRICE_WEBHOOK_URL (optional) — your middleware returns normalized rows.

Without keys, responses fall back to heuristic estimates (previous behaviour) with clear notes.
"""

from __future__ import annotations

import logging
import re
import statistics
from typing import Any, Dict, List, Optional, Tuple

import httpx

from app.config import settings
from app.services.http_client import httpx_client_kwargs

logger = logging.getLogger(__name__)

SERPAPI_SEARCH_URL = "https://serpapi.com/search.json"
RAINFOREST_REQUEST_URL = "https://api.rainforestapi.com/request"

# Canonical label → substrings matched against Google Shopping `source` / merchant name (lowercased)
PLATFORM_RULES: List[Tuple[str, Tuple[str, ...]]] = [
    ("Amazon", ("amazon", "amazon.in", "amazon india")),
    ("Flipkart", ("flipkart",)),
    ("IndiaMart", ("indiamart", "india mart", "india-mart")),
    ("Snapdeal", ("snapdeal",)),
    ("Paytm", ("paytm", "paytm mall")),
    ("Meesho", ("meesho",)),
    ("JioMart", ("jiomart", "jio mart", "reliance digital", "reliance jio")),
]

# Order shown in UI after GeM
PLATFORM_ORDER = ["Amazon", "Flipkart", "IndiaMart", "Snapdeal", "Paytm", "Meesho", "JioMart", "Other"]

# Heuristic fallback multipliers vs GeM reference when no live data (indicative only)
FALLBACK_FACTOR = {
    "Amazon": 0.92,
    "Flipkart": 0.95,
    "IndiaMart": 0.88,
    "Snapdeal": 0.94,
    "Paytm": 0.96,
    "Meesho": 0.93,
    "JioMart": 0.97,
    "Other": 1.02,
}


def _parse_inr_number(val: Any) -> Optional[float]:
    if val is None:
        return None
    if isinstance(val, (int, float)) and not isinstance(val, bool):
        x = float(val)
        return x if x > 0 else None
    s = str(val).strip()
    if not s:
        return None
    s = re.sub(r"[^\d.,]", "", s.replace(",", ""))
    if not s:
        return None
    try:
        x = float(s)
        return x if x > 0 else None
    except ValueError:
        return None


def _classify_merchant(source: Optional[str]) -> str:
    if not source:
        return "Other"
    sl = source.lower()
    for name, needles in PLATFORM_RULES:
        if any(n in sl for n in needles):
            return name
    return "Other"


def _median_prices(prices: List[float]) -> float:
    clean = [p for p in prices if p and p > 0]
    if not clean:
        return 0.0
    return round(float(statistics.median(clean)), 2)


def _product_query_from_bid(bid: Dict[str, Any]) -> str:
    title = (
        bid.get("title")
        or bid.get("bid_title")
        or bid.get("tender_title")
        or bid.get("keyword_searched")
        or ""
    )
    title = str(title).strip()
    if len(title) > 120:
        title = title[:117] + "..."
    cat = bid.get("category") or bid.get("bid_category") or ""
    if cat and len(title) + len(str(cat)) < 140:
        title = f"{title} {cat}".strip()
    return title or "procurement supplies"


async def _fetch_webhook(query: str, gem_price: float = 0.0) -> Optional[List[Dict[str, Any]]]:
    url = (settings.MARKET_PRICE_WEBHOOK_URL or "").strip()
    if not url:
        return None
    timeout = float(settings.MARKET_PRICE_FETCH_TIMEOUT_SEC or 18.0)
    payload = {"query": query[:500], "gem_price": gem_price}
    headers = {"Content-Type": "application/json", "Accept": "application/json"}
    secret = (settings.MARKET_PRICE_WEBHOOK_SECRET or "").strip()
    if secret:
        headers["X-Webhook-Secret"] = secret
    try:
        async with httpx.AsyncClient(**httpx_client_kwargs({"timeout": timeout})) as client:
            r = await client.post(url, json=payload, headers=headers)
            r.raise_for_status()
            data = r.json()
        src = data.get("sources")
        if isinstance(src, list) and src:
            return src
    except Exception as e:
        logger.warning("marketplace webhook failed: %s", e)
    return None


async def _fetch_serpapi_google_shopping(query: str) -> Dict[str, List[float]]:
    key = (settings.SERPAPI_API_KEY or "").strip()
    if not key or not query:
        return {}
    timeout = float(settings.MARKET_PRICE_FETCH_TIMEOUT_SEC or 18.0)
    params: Dict[str, Any] = {
        "engine": "google_shopping",
        "q": query[:200],
        "api_key": key,
        "gl": "in",
        "hl": "en",
    }
    loc = (settings.SERPAPI_LOCATION or "").strip()
    if loc:
        params["location"] = loc
    buckets: Dict[str, List[float]] = {k: [] for k in PLATFORM_ORDER}
    try:
        async with httpx.AsyncClient(**httpx_client_kwargs({"timeout": timeout})) as client:
            r = await client.get(SERPAPI_SEARCH_URL, params=params)
            r.raise_for_status()
            data = r.json()
    except Exception as e:
        logger.warning("SerpAPI google_shopping failed: %s", e)
        return {}

    rows: List[Dict[str, Any]] = []
    for k in ("shopping_results", "immersive_products", "popular_products"):
        block = data.get(k)
        if isinstance(block, list):
            rows.extend(block)

    for item in rows:
        src = item.get("source") or item.get("merchant") or item.get("store") or ""
        price = _parse_inr_number(item.get("extracted_price"))
        if price is None:
            price = _parse_inr_number(item.get("price"))
        if price is None:
            continue
        label = _classify_merchant(str(src) if src else None)
        if label not in buckets:
            label = "Other"
        buckets[label].append(price)

    return {k: v for k, v in buckets.items() if v}


async def _fetch_rainforest_amazon(query: str) -> List[float]:
    key = (settings.RAINFOREST_API_KEY or "").strip()
    if not key or not query:
        return []
    timeout = float(settings.MARKET_PRICE_FETCH_TIMEOUT_SEC or 18.0)
    params = {
        "api_key": key,
        "type": "search",
        "amazon_domain": "amazon.in",
        "search_term": query[:200],
    }
    out: List[float] = []
    try:
        async with httpx.AsyncClient(**httpx_client_kwargs({"timeout": timeout})) as client:
            r = await client.get(RAINFOREST_REQUEST_URL, params=params)
            r.raise_for_status()
            data = r.json()
    except Exception as e:
        logger.warning("Rainforest search failed: %s", e)
        return out

    for block in (data.get("search_results") or []):
        if not isinstance(block, dict):
            continue
        pr = block.get("price") or {}
        if isinstance(pr, dict):
            val = _parse_inr_number(pr.get("value"))
        else:
            val = _parse_inr_number(pr)
        if val:
            out.append(val)
    return out[:25]


async def fetch_retail_price_buckets(query: str, gem_price: float = 0.0) -> Dict[str, List[float]]:
    """Aggregate INR prices by canonical platform label."""
    q = (query or "").strip()
    if not q:
        return {}

    hook = await _fetch_webhook(q, gem_price)
    if hook:
        buckets: Dict[str, List[float]] = {k: [] for k in PLATFORM_ORDER}
        for row in hook:
            if not isinstance(row, dict):
                continue
            name = str(row.get("source") or "").strip()
            if not name:
                continue
            price = _parse_inr_number(row.get("avg_price") or row.get("price"))
            if price is None:
                continue
            canonical = name if name in PLATFORM_ORDER or name == "Other" else _classify_merchant(name)
            if canonical not in buckets:
                canonical = "Other"
            buckets[canonical].append(price)
        merged = {k: v for k, v in buckets.items() if v}
        if merged:
            return merged

    serp = await _fetch_serpapi_google_shopping(q)
    if serp:
        return serp

    amz = await _fetch_rainforest_amazon(q)
    if amz:
        return {"Amazon": amz}

    return {}


def _build_rows(
    gem_price: float,
    gem_count: int,
    gem_note: str,
    buckets: Dict[str, List[float]],
) -> List[Dict[str, Any]]:
    sources: List[Dict[str, Any]] = [
        {
            "source": "GeM",
            "avg_price": round(float(gem_price), 2) if gem_price else 0.0,
            "bid_count": int(gem_count),
            "note": gem_note,
        }
    ]
    live_any = any(buckets.values())

    for plat in PLATFORM_ORDER:
        prices = buckets.get(plat) or []
        if prices:
            med = _median_prices(prices)
            sources.append({
                "source": plat,
                "avg_price": med,
                "bid_count": len(prices),
                "note": f"Live median from {len(prices)} listing(s)",
            })
        else:
            est = round(float(gem_price) * FALLBACK_FACTOR.get(plat, 1.0), 2) if gem_price else 0.0
            note = "Live listings (configure SerpAPI / webhook)" if not live_any else "No matching listings in feed"
            if not gem_price:
                note = "Set bid value for estimate"
            sources.append({
                "source": plat,
                "avg_price": est,
                "bid_count": 0,
                "note": note,
            })
    return sources


async def build_market_price_comparison(
    *,
    gem_price: float,
    gem_count: int,
    query: str,
    gem_note: str,
) -> Dict[str, Any]:
    buckets = await fetch_retail_price_buckets(query, gem_price)
    live_any = any(buckets.values())
    try:
        ill = float(getattr(settings, "MARKET_PRICE_ILLUSTRATIVE_INR", 0) or 0)
    except (TypeError, ValueError):
        ill = 0.0

    effective_gem = float(gem_price or 0)
    illustrative = False
    if effective_gem <= 0 and not live_any and ill > 0:
        effective_gem = ill
        illustrative = True

    row_note = gem_note
    if illustrative:
        row_note = (
            f"{gem_note} — illustrative ₹{ill:,.0f} baseline (add bid amounts or SerpAPI for real figures)"
        )

    sources = _build_rows(effective_gem, gem_count, row_note, buckets)
    meta = {
        "query_used": query[:300] if query else "",
        "live_sources": sorted({k for k, v in buckets.items() if v}),
        "illustrative_baseline": illustrative,
        "illustrative_amount_inr": round(ill, 2) if illustrative else None,
        "providers": {
            "serpapi": bool((settings.SERPAPI_API_KEY or "").strip()),
            "rainforest": bool((settings.RAINFOREST_API_KEY or "").strip()),
            "webhook": bool((settings.MARKET_PRICE_WEBHOOK_URL or "").strip()),
        },
    }
    return {"sources": sources, "currency": "INR", "market_meta": meta}


async def build_market_comparison_for_bid(bid: Dict[str, Any]) -> Dict[str, Any]:
    val = bid.get("value") or bid.get("bid_value") or bid.get("estimated_value") or bid.get("bidValue")
    gem_price = 0.0
    if val is not None and val != "":
        try:
            gem_price = round(float(val), 2)
        except (TypeError, ValueError):
            parsed = _parse_inr_number(val)
            if parsed:
                gem_price = round(parsed, 2)
    q = _product_query_from_bid(bid)
    return await build_market_price_comparison(
        gem_price=gem_price,
        gem_count=1,
        query=q,
        gem_note="This bid",
    )
