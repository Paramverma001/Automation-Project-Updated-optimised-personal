"""Unit tests for marketplace price helpers (no external HTTP)."""

from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

from app.services.marketplace_price_service import (
    _classify_merchant,
    _parse_inr_number,
    _product_query_from_bid,
    build_market_price_comparison,
)


def test_parse_inr_number():
    assert _parse_inr_number(None) is None
    assert _parse_inr_number("") is None
    assert _parse_inr_number(1250) == 1250.0
    assert _parse_inr_number("₹1,234.50") == 1234.5
    assert _parse_inr_number("INR 99") == 99.0


def test_classify_merchant():
    assert _classify_merchant("") == "Other"
    assert _classify_merchant("Amazon.in") == "Amazon"
    assert _classify_merchant("Flipkart") == "Flipkart"
    assert _classify_merchant("India Mart Seller") == "IndiaMart"
    assert _classify_merchant("snapdeal.com") == "Snapdeal"
    assert _classify_merchant("Unknown Shop") == "Other"


def test_product_query_from_bid():
    assert _product_query_from_bid({}) == "procurement supplies"
    assert _product_query_from_bid({"title": "  Laptop bags  "}) == "Laptop bags"
    long = "x" * 200
    q = _product_query_from_bid({"title": long})
    assert len(q) <= 120
    assert q.endswith("...")


async def test_illustrative_baseline_when_no_live_data():
    mock_settings = SimpleNamespace(
        SERPAPI_API_KEY="",
        RAINFOREST_API_KEY="",
        MARKET_PRICE_WEBHOOK_URL="",
        MARKET_PRICE_ILLUSTRATIVE_INR=100_000.0,
    )
    with (
        patch(
            "app.services.marketplace_price_service.fetch_retail_price_buckets",
            new_callable=AsyncMock,
            return_value={},
        ),
        patch("app.services.marketplace_price_service.settings", mock_settings),
    ):
        out = await build_market_price_comparison(
            gem_price=0,
            gem_count=0,
            query="paper",
            gem_note="Test",
        )
    assert out["market_meta"]["illustrative_baseline"] is True
    assert out["sources"][0]["source"] == "GeM"
    assert out["sources"][0]["avg_price"] == 100_000.0
    assert out["sources"][1]["avg_price"] == round(100_000.0 * 0.92, 2)
