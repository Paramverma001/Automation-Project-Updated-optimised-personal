"""GeM BidPlus client – fetch bids via Playwright and optional direct POST."""

import asyncio
import json
import logging
from typing import Any, Dict, List, Optional
from urllib.parse import urlencode

import httpx
from playwright.async_api import async_playwright

from app.config import settings
from app.services.http_client import httpx_client_kwargs

logger = logging.getLogger(__name__)

GEM_BIDPLUS_URL = settings.GEM_BIDPLUS_URL
GEM_ALL_BIDS_DATA_URL = f"{GEM_BIDPLUS_URL}/all-bids-data"


def _first(val) -> Any:
    if isinstance(val, list) and val:
        return val[0]
    return val


def _normalize_gem_bid(b: Dict[str, Any]) -> Dict[str, Any]:
    bid_id = str(
        b.get("id") or b.get("bid_id") or b.get("tender_id") or b.get("_id") or b.get("bidId") or ""
    )
    if isinstance(bid_id, dict):
        bid_id = str(bid_id.get("id", bid_id.get("$oid", "")))
    bid_number = _first(b.get("b_bid_number")) or b.get("bid_number") or b.get("bidNo")
    title = (
        _first(b.get("b_category_name"))
        or _first(b.get("bd_category_name"))
        or b.get("title")
        or b.get("bid_title")
        or b.get("tender_title")
        or bid_number
        or bid_id
    )
    if isinstance(title, list):
        title = _first(title) or str(title)
    return {
        "id": bid_id,
        "bid_id": bid_id,
        "tender_id": bid_id,
        "bid_number": bid_number,
        "title": str(title) if title else "",
        "bid_title": str(title) if title else "",
        "category": _first(b.get("b_category_name")) or b.get("category"),
        "quantity": _first(b.get("b_total_quantity")) or b.get("quantity"),
        "end_date": _first(b.get("final_end_date_sort")) or b.get("end_date") or b.get("deadline") or b.get("last_date"),
        "start_date": _first(b.get("final_start_date_sort")) or b.get("start_date"),
        "status": "Open" if _first(b.get("b_status")) == 1 else "Closed",
        "source_url": f"{GEM_BIDPLUS_URL}/showbidDocument/{bid_id}" if bid_id else (b.get("url") or b.get("link")),
        "url": f"{GEM_BIDPLUS_URL}/showbidDocument/{bid_id}" if bid_id else (b.get("url") or b.get("link")),
        "buyer_dept": _first(b.get("ba_official_details_deptName")) or b.get("buyer_dept"),
        "buyer_ministry": _first(b.get("ba_official_details_minName")) or b.get("buyer_ministry"),
    }


GEM_HEADERS = {
    "Accept": "application/json, text/javascript, */*; q=0.01",
    "Accept-Language": "en-IN,en-GB;q=0.9,en-US;q=0.8,en;q=0.7",
    "Cache-Control": "no-cache",
    "Connection": "keep-alive",
    "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
    "Origin": GEM_BIDPLUS_URL,
    "Pragma": "no-cache",
    "Referer": f"{GEM_BIDPLUS_URL}/all-bids",
    "Sec-Fetch-Dest": "empty",
    "Sec-Fetch-Mode": "cors",
    "Sec-Fetch-Site": "same-origin",
    "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/144.0.0.0 Safari/537.36",
    "X-Requested-With": "XMLHttpRequest",
    "sec-ch-ua": '"Not(A:Brand";v="8", "Chromium";v="144", "Google Chrome";v="144"',
    "sec-ch-ua-mobile": "?0",
    "sec-ch-ua-platform": '"macOS"',
}


async def _get_session_cookies_and_csrf() -> tuple[Dict[str, str], str]:
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        context = await browser.new_context(
            user_agent=GEM_HEADERS["User-Agent"],
            viewport={"width": 1280, "height": 720},
            locale="en-IN",
        )
        page = await context.new_page()
        try:
            await page.goto(f"{GEM_BIDPLUS_URL}/all-bids", wait_until="domcontentloaded", timeout=30000)
            await page.wait_for_load_state("networkidle", timeout=20000)
            wait_sec = float(getattr(settings, "GEM_SCRAPER_COOKIE_WAIT_SEC", 2.0) or 2.0)
            await asyncio.sleep(min(max(wait_sec, 0.5), 8.0))
            cookies = await context.cookies()
            cookie_str = "; ".join(f"{c['name']}={c['value']}" for c in cookies)
            csrf = ""
            for c in cookies:
                if c["name"] == "csrf_gem_cookie":
                    csrf = c["value"]
                    break
            if not csrf:
                for c in cookies:
                    if "csrf" in c["name"].lower():
                        csrf = c["value"]
                        break
            if not csrf:
                for sel in ['input[name="csrf_bd_gem_nk"]', 'input[name*="csrf"]', '[name*="csrf"]']:
                    csrf_elem = await page.query_selector(sel)
                    if csrf_elem:
                        csrf = await csrf_elem.get_attribute("value") or ""
                        if csrf:
                            break
            if not csrf:
                logger.warning("CSRF token not found; cookies: %s", [c["name"] for c in cookies])
            return {"Cookie": cookie_str, **GEM_HEADERS}, csrf
        finally:
            await browser.close()


def _find_bid_list(obj: Any, depth: int = 0) -> Optional[List]:
    """Recursively search for a list of bid-like dicts (have id/bid_id/tender_id)."""
    if depth > 5:
        return None
    if isinstance(obj, list) and obj and isinstance(obj[0], dict):
        sample = obj[0]
        if any(k in sample for k in ("id", "bid_id", "tender_id", "b_bid_number", "_id")):
            return obj
    if isinstance(obj, dict):
        for k in ("docs", "data", "rows", "result", "bids", "content", "aaData"):
            found = _find_bid_list(obj.get(k), depth + 1)
            if found:
                return found
        for v in obj.values():
            found = _find_bid_list(v, depth + 1)
            if found:
                return found
    return None


def _extract_bids_from_response(data: Any) -> List[Dict[str, Any]]:
    raw = None
    if isinstance(data, dict):
        resp = data.get("response")
        if isinstance(resp, dict):
            inner = resp.get("response")
            if isinstance(inner, dict) and "docs" in inner:
                raw = inner["docs"]
            else:
                raw = resp.get("data") or resp.get("docs")
        if raw is None:
            raw = data.get("data") or data.get("bids") or data.get("rows") or data.get("result")
        if raw is None:
            raw = _find_bid_list(data)
    elif isinstance(data, list) and data and isinstance(data[0], dict):
        raw = data

    if raw is None:
        raw = _find_bid_list(data) if data else []

    if isinstance(raw, list):
        return [_normalize_gem_bid(b) for b in raw if isinstance(b, dict)]
    if isinstance(raw, dict) and "data" in raw:
        return [_normalize_gem_bid(b) for b in raw.get("data", []) if isinstance(b, dict)]
    return []


async def _fetch_via_page_interaction(keyword: str = "", page_num: int = 1) -> List[Dict[str, Any]]:
    captured: List[Any] = []

    async def handle_response(response):
        url = response.url or ""
        if "bids-data" in url:
            try:
                if response.status == 200:
                    body = await response.json()
                    if body and (isinstance(body, (dict, list))):
                        captured.append(body)
            except Exception:
                pass

    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        context = await browser.new_context(
            user_agent="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
            viewport={"width": 1280, "height": 720},
            locale="en-IN",
        )
        page = await context.new_page()
        page.on("response", handle_response)
        try:
            await page.goto(f"{GEM_BIDPLUS_URL}/all-bids", wait_until="domcontentloaded", timeout=60000)
            await page.wait_for_load_state("networkidle", timeout=25000)
            await asyncio.sleep(2)
            search_selectors = [
                'input[name="searchBid"]',
                'input[id="searchBid"]',
                'input[placeholder*="Search"]',
                'input[placeholder*="search"]',
                'input[placeholder*="keyword"]',
                'input[type="search"]',
                '#searchBid',
                'input.form-control',
                'input[type="text"]',
            ]
            search_input = None
            for sel in search_selectors:
                search_input = await page.query_selector(sel)
                if search_input:
                    break
            if search_input:
                await search_input.fill(keyword or "")
                await asyncio.sleep(0.5)
            btn_selectors = [
                'button[type="submit"]',
                'input[type="submit"]',
                'button:has-text("Search")',
                'a:has-text("Search")',
                '.btn-search',
                '.search-btn',
                'button.btn',
                '[onclick*="search"]',
            ]
            for sel in btn_selectors:
                btn = await page.query_selector(sel)
                if btn:
                    await btn.click()
                    break
            else:
                if search_input:
                    await search_input.press("Enter")
            await asyncio.sleep(5)
            for data in captured:
                bids = _extract_bids_from_response(data)
                if bids:
                    logger.info("Fetched %d bids via page interaction (keyword=%r)", len(bids), keyword)
                    return bids
            if page_num > 1 and captured:
                next_btn = await page.query_selector('a:has-text("Next"), button:has-text("Next"), .pagination a')
                if next_btn:
                    await next_btn.click()
                    await asyncio.sleep(3)
                    for data in captured:
                        bids = _extract_bids_from_response(data)
                        if bids:
                            return bids
            scraped = await _scrape_bids_from_table(page)
            if scraped:
                logger.info("Fetched %d bids via table scrape", len(scraped))
                return scraped

            return []
        finally:
            await browser.close()


async def _scrape_bids_from_table(page) -> List[Dict[str, Any]]:
    try:
        rows = await page.query_selector_all("table tbody tr, .bid-row, [data-bid-id]")
        bids = []
        for row in rows[:100]:
            try:
                bid_id = await row.get_attribute("data-bid-id") or await row.get_attribute("data-id")
                cells = await row.query_selector_all("td")
                texts = []
                for c in cells:
                    t = await c.text_content()
                    texts.append((t or "").strip())
                if not bid_id and texts:
                    bid_id = texts[0] if texts else ""
                link = await row.query_selector("a[href*='showbidDocument'], a[href*='bid-details']")
                url = None
                if link:
                    url = await link.get_attribute("href")
                    if url and not url.startswith("http"):
                        url = f"{GEM_BIDPLUS_URL}{url}" if url.startswith("/") else f"{GEM_BIDPLUS_URL}/{url}"
                if bid_id or (texts and len(texts) >= 2):
                    bids.append({
                        "id": str(bid_id or ""),
                        "bid_id": str(bid_id or ""),
                        "tender_id": str(bid_id or ""),
                        "title": texts[1] if len(texts) > 1 else (texts[0] if texts else ""),
                        "bid_title": texts[1] if len(texts) > 1 else (texts[0] if texts else ""),
                        "source_url": url,
                        "url": url,
                        "status": "Open",
                    })
            except Exception:
                continue
        return bids
    except Exception as e:
        logger.debug("Table scrape failed: %s", e)
        return []


async def _fetch_bids_via_post(
    keyword: str = "",
    page_num: int = 1,
    headers: Optional[Dict[str, str]] = None,
    csrf: str = "",
    bid_status: str = "ongoing_bids",
    sort: str = "Bid-End-Date-Oldest",
) -> List[Dict[str, Any]]:
    """Single all-bids-data POST using an existing Cookie/CSRF session (no browser)."""
    headers = dict(headers or {})
    if not headers.get("Cookie") and not (csrf or "").strip():
        return []
    try:
        payload_obj: Dict[str, Any] = {
            "param": {"searchBid": keyword, "searchType": "fullText"},
            "filter": {
                "bidStatusType": bid_status,
                "byType": "all",
                "highBidValue": "",
                "byEndDate": {"from": "", "to": ""},
                "sort": sort,
            },
        }
        if page_num > 1:
            payload_obj["page"] = page_num
        payload_encoded = urlencode({"payload": json.dumps(payload_obj)})
        body = f"{payload_encoded}&csrf_bd_gem_nk={csrf}" if csrf else payload_encoded
        req_headers = {**GEM_HEADERS, **headers}
        async with httpx.AsyncClient(**httpx_client_kwargs({"timeout": 90.0})) as client:
            resp = await client.post(GEM_ALL_BIDS_DATA_URL, headers=req_headers, content=body)
            resp.raise_for_status()
            data = resp.json()
        bids = _extract_bids_from_response(data)
        if bids:
            logger.info("Fetched %d bids via POST page=%s keyword=%r", len(bids), page_num, keyword)
        return bids
    except Exception as e:
        logger.warning("GeM POST page %s failed: %s", page_num, e)
        return []


async def fetch_bids_from_gem(
    keyword: str = "",
    page_num: int = 1,
    bid_status: str = "ongoing_bids",
    sort: str = "Bid-End-Date-Oldest",
) -> List[Dict[str, Any]]:
    """One page: one Playwright session + POST, or full page fallback."""
    try:
        headers, csrf = await _get_session_cookies_and_csrf()
        bids = await _fetch_bids_via_post(
            keyword=keyword,
            page_num=page_num,
            headers=headers,
            csrf=csrf,
            bid_status=bid_status,
            sort=sort,
        )
        if bids:
            return bids
    except Exception as e:
        logger.warning("Direct POST path failed: %s", e)

    logger.info("Trying page interaction for keyword=%r", keyword)
    return await _fetch_via_page_interaction(keyword=keyword, page_num=page_num)


async def fetch_gem_raw_debug(keyword: str = "laptop", page_num: int = 1) -> Dict[str, Any]:
    """
    Debug: fetch from GeM and return raw response structure (keys, types, sample).
    Use to fix parsing when Fetched=0.
    """
    headers, csrf = await _get_session_cookies_and_csrf()
    payload_obj = {
        "param": {"searchBid": keyword, "searchType": "fullText"},
        "filter": {
            "bidStatusType": "ongoing_bids",
            "byType": "all",
            "highBidValue": "",
            "byEndDate": {"from": "", "to": ""},
            "sort": "Bid-End-Date-Oldest",
        },
    }
    if page_num > 1:
        payload_obj["page"] = page_num
    payload_encoded = urlencode({"payload": json.dumps(payload_obj)})
    body = f"{payload_encoded}&csrf_bd_gem_nk={csrf}"

    async with httpx.AsyncClient(**httpx_client_kwargs({"timeout": 60.0})) as client:
        resp = await client.post(GEM_ALL_BIDS_DATA_URL, headers=headers, content=body)
        resp.raise_for_status()
        data = resp.json()

    def _summarize(obj, depth=0):
        if depth > 3:
            return "..."
        if isinstance(obj, dict):
            return {k: _summarize(v, depth + 1) for k, v in list(obj.items())[:8]}
        if isinstance(obj, list):
            return [_summarize(obj[0], depth + 1) if obj else None, f"... len={len(obj)}"]
        if isinstance(obj, str) and len(obj) > 80:
            return obj[:80] + "..."
        return type(obj).__name__ if obj is None or isinstance(obj, (bool, int, float)) else str(obj)[:80]

    return {
        "status_code": resp.status_code,
        "top_level_keys": list(data.keys()) if isinstance(data, dict) else "not_a_dict",
        "summary": _summarize(data),
        "raw_sample": str(data)[:1500],
    }


async def fetch_all_bids_paginated(keyword: str = "", max_pages: int = 5) -> List[Dict[str, Any]]:
    """
    Multi-page fetch: **one** Playwright session, then HTTP POST for each page.
    Avoids launching a browser per page (was the main production bottleneck).
    """
    all_bids: List[Dict[str, Any]] = []
    seen_ids: set = set()
    max_pages = max(1, min(int(max_pages or 1), 10))

    headers: Dict[str, str] = {}
    csrf = ""
    try:
        headers, csrf = await _get_session_cookies_and_csrf()
    except Exception as e:
        logger.warning("GeM session bootstrap failed: %s", e)

    post_ready = bool(headers.get("Cookie") or (csrf or "").strip())
    tried_browser_fallback = False

    for page in range(1, max_pages + 1):
        bids: List[Dict[str, Any]] = []
        if post_ready:
            bids = await _fetch_bids_via_post(keyword=keyword, page_num=page, headers=headers, csrf=csrf)
        if not bids and page == 1 and not tried_browser_fallback:
            logger.info("POST returned no bids on page 1; falling back to browser interaction once")
            bids = await _fetch_via_page_interaction(keyword=keyword, page_num=page)
            tried_browser_fallback = True
        if not bids:
            break
        for b in bids:
            bid_id = b.get("id") or b.get("bid_id") or b.get("tender_id") or str(b)
            if bid_id and bid_id not in seen_ids:
                seen_ids.add(bid_id)
                all_bids.append(b)
    return all_bids
