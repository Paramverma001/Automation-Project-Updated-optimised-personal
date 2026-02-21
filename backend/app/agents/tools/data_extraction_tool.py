"""Data extraction tool for agents – parse bid JSON, extract fields."""

from typing import Any, Dict, List


def extract_bid_fields(bid: Dict[str, Any]) -> Dict[str, Any]:
    """Extract key fields from raw GeM bid payload."""
    return {
        "id": bid.get("id") or bid.get("bid_id") or bid.get("tender_id"),
        "title": bid.get("title") or bid.get("bid_title") or bid.get("tender_title") or "",
        "description": bid.get("description") or bid.get("bid_description") or "",
        "end_date": bid.get("end_date") or bid.get("bid_end_date") or bid.get("last_date"),
        "value": bid.get("value") or bid.get("bid_value") or bid.get("estimated_value"),
        "category": bid.get("category") or bid.get("bid_category"),
        "source_url": bid.get("source_url") or bid.get("url") or bid.get("link"),
        "raw": bid,
    }
