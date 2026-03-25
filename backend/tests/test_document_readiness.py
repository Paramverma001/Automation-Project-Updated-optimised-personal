"""Unit tests for bid document readiness (analysis + vault matching)."""

from app.services.document_readiness_service import compute_document_readiness


def test_no_analysis_returns_message():
    out = compute_document_readiness({"title": "X"}, [])
    assert out["has_analysis"] is False
    assert out["message"]
    assert out["items"] == []


def test_gst_pan_signals_and_vault_coverage():
    bid = {
        "ai_analysis": {
            "key_requirements": [
                "• Vendor shall submit GST registration certificate and valid company PAN.",
                "• Earnest money deposit (EMD) of ₹50,000 required via BG or FD.",
            ],
        },
        "compliance": {"eligibility_notes": [], "deviations": []},
        "pdf_extracted_text": "",
    }
    vault = [
        {"id": "a", "category": "gst_certificate", "original_filename": "gst.pdf"},
        {"id": "b", "category": "pan_card", "original_filename": "pan.pdf"},
    ]
    out = compute_document_readiness(bid, vault)
    assert out["has_analysis"] is True
    by_cat = {i["category"]: i for i in out["items"]}
    assert by_cat["gst_certificate"]["status"] == "covered"
    assert by_cat["pan_card"]["status"] == "covered"
    assert by_cat["emd_bank_guarantee"]["status"] == "missing"
    assert out["summary"]["coverage_percent"] is not None
    assert "disclaimer" in out


def test_iso_from_eligibility():
    bid = {
        "ai_analysis": {"key_requirements": ["Supply of widgets"]},
        "compliance": {
            "eligibility_notes": ["Bidder must hold ISO 9001:2015 certification for manufacturing."],
            "deviations": [],
        },
        "pdf_extracted_text": "",
    }
    out = compute_document_readiness(bid, [])
    cats = {i["category"] for i in out["items"]}
    assert "iso_certifications" in cats
