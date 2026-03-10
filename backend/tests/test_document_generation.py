"""
Tests for document generation (DOCX, Excel, PDF).
These test the writer_agent functions directly (no MongoDB required).

Run with: cd backend && TESTING=1 pytest tests/test_document_generation.py -v
"""

import pytest


SAMPLE_BID = {
    "bid_id": "GEM/2026/B/12345",
    "title": "Supply of Laptops for Government Office",
    "value": "₹50,00,000",
    "end_date": "2026-03-15",
    "buyer_dept": "Ministry of Electronics",
    "buyer_ministry": "MeitY",
    "category": "IT Equipment",
    "quantity": "100 units",
}

SAMPLE_ANALYSIS = {
    "key_requirements": [
        "Intel i7 or equivalent processor",
        "16GB RAM minimum",
        "512GB SSD",
        "3 year warranty mandatory",
    ],
    "summary": "Supply of 100 business laptops with specific configuration requirements.",
}

SAMPLE_COMPLIANCE = {
    "status": "ELIGIBLE",
    "eligibility_notes": ["OEM authorization required", "ISO 9001 certified"],
    "deviations": ["Extended warranty may be needed"],
}


def test_generate_bid_docx():
    """generate_bid_docx returns non-empty bytes."""
    from app.agents.writer_agent import generate_bid_docx
    result = generate_bid_docx(SAMPLE_BID, SAMPLE_ANALYSIS, SAMPLE_COMPLIANCE)
    assert result is not None
    assert isinstance(result, bytes)
    assert len(result) > 100


def test_generate_bid_docx_empty_data():
    """generate_bid_docx handles empty inputs without crashing."""
    from app.agents.writer_agent import generate_bid_docx
    result = generate_bid_docx({}, {}, {})
    assert result is not None
    assert isinstance(result, bytes)


def test_generate_compliance_excel():
    """generate_compliance_excel returns non-empty bytes."""
    from app.agents.writer_agent import generate_compliance_excel
    result = generate_compliance_excel(SAMPLE_BID, SAMPLE_ANALYSIS, SAMPLE_COMPLIANCE)
    assert result is not None
    assert isinstance(result, bytes)
    assert len(result) > 100


def test_generate_compliance_excel_empty():
    """generate_compliance_excel handles empty inputs."""
    from app.agents.writer_agent import generate_compliance_excel
    result = generate_compliance_excel({}, {}, {})
    assert result is not None
    assert isinstance(result, bytes)


def test_generate_bid_pdf():
    """generate_bid_pdf returns valid PDF bytes."""
    from app.agents.writer_agent import generate_bid_pdf
    result = generate_bid_pdf(SAMPLE_BID, SAMPLE_ANALYSIS, SAMPLE_COMPLIANCE)
    assert result is not None
    assert isinstance(result, bytes)
    assert len(result) > 100
    assert result[:5] == b"%PDF-"


def test_generate_bid_pdf_empty():
    """generate_bid_pdf handles empty inputs without crashing."""
    from app.agents.writer_agent import generate_bid_pdf
    result = generate_bid_pdf({}, {}, {})
    assert result is not None
    assert isinstance(result, bytes)
    assert result[:5] == b"%PDF-"
