"""Helpers for analytics price reference."""

from app.services.analytics_service import _numeric_bid_value_from_doc


def test_numeric_bid_value_from_doc_empty():
    assert _numeric_bid_value_from_doc({}) is None
    assert _numeric_bid_value_from_doc({"value": 0}) is None
    assert _numeric_bid_value_from_doc({"value": -1}) is None


def test_numeric_bid_value_from_doc_numbers():
    assert _numeric_bid_value_from_doc({"value": 125000.5}) == 125000.5
    assert _numeric_bid_value_from_doc({"bid_value": 99}) == 99.0
    assert _numeric_bid_value_from_doc({"estimated_value": 1}) == 1.0
    assert _numeric_bid_value_from_doc({"bidValue": 5000}) == 5000.0


def test_numeric_bid_value_from_doc_strings():
    assert _numeric_bid_value_from_doc({"value": "₹1,234"}) == 1234.0
    assert _numeric_bid_value_from_doc({"bid_value": "INR 50000"}) == 50000.0
