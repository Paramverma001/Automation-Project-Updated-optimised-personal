"""GeM BidPlus client – fetch bids via Playwright and optional direct POST."""

import asyncio
import json
import logging
from typing import Any, Dict, List, Optional
from urllib.parse import urlencode

import httpx
from playwright.async_api import async_playwright

logger = logging.getLogger(__name__)

GEM_BIDPLUS_URL = "https://bidplus.gem.gov.in"
GEM_ALL_BIDS_DATA_URL = f"{GEM_BIDPLUS_URL}/all-bids-data"


def _first(val) -> Any:
    if isinstance(val, list) and val:
        return val[0]
    return val


def _normalize_gem_bid(b: Dict[str, Any]) -> Dict[str, Any]:
    bid_id = str(b.get("id", ""))
    bid_number = _first(b.get("b_bid_number"))
    title = _first(b.get("b_category_name")) or _first(b.get("bd_category_name")) or bid_number or bid_id
    return {
        "id": bid_id,
        "bid_id": bid_id,
        "tender_id": bid_id,
        "bid_number": bid_number,
        "title": title,
        "bid_title": title,
        "category": _first(b.get("b_category_name")),
        "quantity": _first(b.get("b_total_quantity")),
        "end_date": _first(b.get("final_end_date_sort")),
        "start_date": _first(b.get("final_start_date_sort")),
        "status": "Open" if _first(b.get("b_status")) == 1 else "Closed",
        "source_url": f"{GEM_BIDPLUS_URL}/showbidDocument/{bid_id}" if bid_id else None,
        "url": f"{GEM_BIDPLUS_URL}/showbidDocument/{bid_id}" if bid_id else None,
        "buyer_dept": _first(b.get("ba_official_details_deptName")),
        "buyer_ministry": _first(b.get("ba_official_details_minName")),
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
            await asyncio.sleep(4)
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


def _extract_bids_from_response(data: Any) -> List[Dict[str, Any]]:
    bids = []
    if isinstance(data, dict):
        resp = data.get("response")
        if isinstance(resp, dict):
            inner = resp.get("response")
            if isinstance(inner, dict) and "docs" in inner:
                raw = inner["docs"]
            else:
                raw = resp.get("data") or resp.get("docs")
        else:
            raw = data.get("data") or data.get("bids") or data.get("rows") or data.get("result")
        if isinstance(raw, list):
            bids = [_normalize_gem_bid(b) for b in raw if isinstance(b, dict)]
        elif isinstance(raw, dict) and "data" in raw:
            bids = [_normalize_gem_bid(b) for b in raw.get("data", []) if isinstance(b, dict)]
        elif isinstance(raw, dict):
            bids = [_normalize_gem_bid(b) for b in raw.values() if isinstance(b, dict)]
    elif isinstance(data, list):
        bids = [_normalize_gem_bid(b) for b in data if isinstance(b, dict)]
    return bids if isinstance(bids, list) else []


async def _fetch_via_page_interaction(keyword: str = "", page_num: int = 1) -> List[Dict[str, Any]]:
    captured: List[Any] = []

    async def handle_response(response):
        url = response.url or ""
        if "all-bids" in url or "bids-data" in url:
            try:
                body = await response.json()
                if body:
                    captured.append(body)
            except Exception:
                pass

    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        context = await browser.new_context(
            user_agent="Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/144.0.0.0 Safari/537.36",
            viewport={"width": 1280, "height": 720},
            locale="en-IN",
        )
        page = await context.new_page()
        page.on("response", handle_response)
        try:
            await page.goto(f"{GEM_BIDPLUS_URL}/all-bids", wait_until="networkidle", timeout=45000)
            await asyncio.sleep(2)
            search_selectors = [
                'input[name="searchBid"]',
                'input[placeholder*="Search"]',
                'input[placeholder*="search"]',
                'input[type="search"]',
                '#searchBid',
                'input.form-control',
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
                    await asyncio.sleep(4)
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


async def fetch_bids_from_gem(
    keyword: str = "",
    page_num: int = 1,
    bid_status: str = "ongoing_bids",
    sort: str = "Bid-End-Date-Oldest",
) -> List[Dict[str, Any]]:
    bids = await _fetch_via_page_interaction(keyword=keyword, page_num=page_num)
    if bids:
        return bids
    logger.info("Page interaction returned no bids, trying direct POST...")
    try:
        headers, csrf = await _get_session_cookies_and_csrf()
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
        body = f"{payload_encoded}&csrf_bd_gem_nk={csrf}"
        async with httpx.AsyncClient(timeout=60.0, follow_redirects=True) as client:
            resp = await client.post(GEM_ALL_BIDS_DATA_URL, headers=headers, content=body)
            resp.raise_for_status()
            data = resp.json()
        bids = _extract_bids_from_response(data)
        if bids:
            logger.info("Fetched %d bids via direct POST", len(bids))
        return bids
    except Exception as e:
        logger.warning("Direct POST failed: %s", e)
        return []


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

    async with httpx.AsyncClient(timeout=60.0, follow_redirects=True) as client:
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
    all_bids: List[Dict[str, Any]] = []
    seen_ids: set = set()

    for page in range(1, max_pages + 1):
        bids = await fetch_bids_from_gem(keyword=keyword, page_num=page)
        if not bids:
            break
        for b in bids:
            bid_id = b.get("id") or b.get("bid_id") or b.get("tender_id") or str(b)
            if bid_id and bid_id not in seen_ids:
                seen_ids.add(bid_id)
                all_bids.append(b)
    return all_bids
