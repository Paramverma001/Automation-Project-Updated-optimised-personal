"""
GeM BidPlus client – extract bids using Playwright (session) + POST to all-bids-data.
Per doc: use Playwright for session/cookies, then POST with same payload as curl.
"""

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
    """GeM uses arrays for many fields; take first element."""
    if isinstance(val, list) and val:
        return val[0]
    return val


def _normalize_gem_bid(b: Dict[str, Any]) -> Dict[str, Any]:
    """Convert GeM bid format (array fields) to our expected format."""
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


async def _get_session_cookies_and_csrf() -> tuple[Dict[str, str], str]:
    """Use Playwright to open GeM BidPlus, get cookies and CSRF token. GeM has no public API - we scrape session."""
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        context = await browser.new_context(
            user_agent="Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
            viewport={"width": 1280, "height": 720},
        )
        page = await context.new_page()
        try:
            await page.goto(f"{GEM_BIDPLUS_URL}/all-bids", wait_until="domcontentloaded", timeout=30000)
            await page.wait_for_load_state("networkidle", timeout=15000)
            await page.wait_for_timeout(3000)
            cookies = await context.cookies()
            cookie_str = "; ".join(f"{c['name']}={c['value']}" for c in cookies)
            csrf = ""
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
                logger.warning("CSRF token not found in page; POST may fail")
            return {"Cookie": cookie_str}, csrf
        finally:
            await browser.close()


async def fetch_bids_from_gem(
    keyword: str = "",
    page_num: int = 1,
    bid_status: str = "ongoing_bids",
    sort: str = "Bid-End-Date-Oldest",
) -> List[Dict[str, Any]]:
    """
    Fetch bids from GeM BidPlus for given keyword and page.
    Uses Playwright for session, then POST to all-bids-data (same as curl).
    """
    headers, csrf = await _get_session_cookies_and_csrf()
    headers.update({
        "Accept": "application/json, text/javascript, */*; q=0.01",
        "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
        "Origin": GEM_BIDPLUS_URL,
        "Referer": f"{GEM_BIDPLUS_URL}/all-bids",
        "X-Requested-With": "XMLHttpRequest",
    })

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
        try:
            data = resp.json()
        except Exception as e:
            logger.error(f"GeM response not JSON: {resp.text[:500]} ... {e}")
            return []

    bids = []
    if isinstance(data, dict):
        # GeM actual structure: response.response.docs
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
        else:
            bids = []
    elif isinstance(data, list):
        bids = [_normalize_gem_bid(b) for b in data if isinstance(b, dict)]
    else:
        bids = []
    if not isinstance(bids, list):
        bids = []

    if not bids and isinstance(data, dict):
        logger.warning(f"GeM response keys: {list(data.keys())[:15]}; sample: {str(data)[:300]}")
    logger.info(f"Fetched {len(bids)} bids from GeM (keyword={keyword!r}, page={page_num})")
    return bids


async def fetch_gem_raw_debug(keyword: str = "laptop", page_num: int = 1) -> Dict[str, Any]:
    """
    Debug: fetch from GeM and return raw response structure (keys, types, sample).
    Use to fix parsing when Fetched=0.
    """
    headers, csrf = await _get_session_cookies_and_csrf()
    headers.update({
        "Accept": "application/json, text/javascript, */*; q=0.01",
        "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
        "Origin": GEM_BIDPLUS_URL,
        "Referer": f"{GEM_BIDPLUS_URL}/all-bids",
        "X-Requested-With": "XMLHttpRequest",
    })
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


async def fetch_all_bids_paginated(
    keyword: str = "",
    max_pages: int = 5,
) -> List[Dict[str, Any]]:
    """Fetch multiple pages of bids until no more results. Empty keyword = full scrape (all ongoing bids)."""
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
