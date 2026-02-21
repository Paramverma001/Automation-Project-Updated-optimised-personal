"""
Writer Agent – Phase 3 per doc. Generates DOCX and Excel from bid + analysis.
"""

import io
import logging
from typing import Any, Dict, List, Optional

logger = logging.getLogger(__name__)


def generate_bid_docx(bid: Dict[str, Any], analysis: Dict[str, Any], compliance: Optional[Dict[str, Any]] = None) -> bytes:
    """
    Generate DOCX for bid response (per doc Phase 3 – Writer Agent).
    Uses python-docx. Returns bytes.
    """
    try:
        from docx import Document
        from docx.shared import Pt
        from docx.enum.text import WD_ALIGN_PARAGRAPH
    except ImportError:
        logger.warning("python-docx not installed; cannot generate DOCX")
        return b""

    doc = Document()
    title = str(bid.get("title") or bid.get("bid_title") or bid.get("tender_title") or "Bid")
    bid_id = str(bid.get("id") or bid.get("bid_id") or bid.get("tender_id") or "-")

    # Title
    h = doc.add_heading("Bid Response Summary", 0)
    h.alignment = WD_ALIGN_PARAGRAPH.CENTER

    doc.add_paragraph()
    p = doc.add_paragraph()
    p.add_run("Bid ID: ").bold = True
    p.add_run(bid_id)
    p = doc.add_paragraph()
    p.add_run("Title: ").bold = True
    p.add_run(title[:500] if len(title) > 500 else title)

    # Key requirements
    reqs = (analysis or {}).get("key_requirements", [])
    if reqs:
        doc.add_paragraph()
        doc.add_heading("Key Requirements", level=1)
        for r in reqs:
            doc.add_paragraph(str(r), style="List Bullet")

    # Compliance
    if compliance:
        doc.add_paragraph()
        doc.add_heading("Compliance Assessment", level=1)
        p = doc.add_paragraph()
        p.add_run("Status: ").bold = True
        p.add_run(str(compliance.get("status", "PENDING_REVIEW")))
        notes = compliance.get("eligibility_notes", [])
        for n in notes:
            doc.add_paragraph(str(n)[:500], style="List Bullet")

    # Output
    buffer = io.BytesIO()
    doc.save(buffer)
    return buffer.getvalue()


def generate_compliance_excel(
    bid: Dict[str, Any],
    analysis: Dict[str, Any],
    compliance: Optional[Dict[str, Any]] = None,
) -> bytes:
    """Phase 4: Generate Excel compliance sheet (per doc)."""
    try:
        from openpyxl import Workbook
        from openpyxl.styles import Font, Alignment
    except ImportError:
        logger.warning("openpyxl not installed; cannot generate Excel")
        return b""

    wb = Workbook()
    ws = wb.active
    ws.title = "Compliance"

    # Header
    ws["A1"] = "Bid ID"
    ws["B1"] = str(bid.get("id") or bid.get("bid_id") or "-")
    ws["A2"] = "Title"
    ws["B2"] = (bid.get("title") or bid.get("bid_title") or "")[:200]
    ws["A3"] = "Compliance Status"
    ws["B3"] = (compliance or {}).get("status", "NOT_CHECKED")

    row = 5
    ws[f"A{row}"] = "Key Requirements"
    ws[f"A{row}"].font = Font(bold=True)
    row += 1
    for r in (analysis or {}).get("key_requirements", []):
        ws[f"A{row}"] = str(r)[:500]
        row += 1

    row += 1
    ws[f"A{row}"] = "Eligibility Notes"
    ws[f"A{row}"].font = Font(bold=True)
    row += 1
    for n in (compliance or {}).get("eligibility_notes", []):
        ws[f"A{row}"] = str(n)[:500]
        row += 1

    ws.column_dimensions["A"].width = 80
    ws.column_dimensions["B"].width = 50

    buffer = io.BytesIO()
    wb.save(buffer)
    return buffer.getvalue()


def generate_bids_summary_excel(bids: List[Dict[str, Any]]) -> bytes:
    """Generate Excel summary report of multiple bids."""
    try:
        from openpyxl import Workbook
        from openpyxl.styles import Font, Alignment
    except ImportError:
        logger.warning("openpyxl not installed; cannot generate report")
        return b""

    wb = Workbook()
    ws = wb.active
    ws.title = "Bid Summary"

    # Header row
    headers = ["Bid ID", "Title", "Value", "Deadline", "Status", "Analyzed"]
    for col, h in enumerate(headers, 1):
        cell = ws.cell(row=1, column=col, value=h)
        cell.font = Font(bold=True)
    row = 2
    for b in bids:
        ws.cell(row=row, column=1, value=str(b.get("bid_id") or b.get("id") or b.get("tender_id") or "-"))
        ws.cell(row=row, column=2, value=str(b.get("title") or b.get("bid_title") or "-")[:200])
        ws.cell(row=row, column=3, value=str(b.get("value") or b.get("bid_value") or "-"))
        ws.cell(row=row, column=4, value=str(b.get("end_date") or b.get("deadline") or "-"))
        ws.cell(row=row, column=5, value=str(b.get("status") or "Open"))
        ws.cell(row=row, column=6, value="Yes" if b.get("ai_analysis") else "No")
        row += 1

    ws.column_dimensions["A"].width = 20
    ws.column_dimensions["B"].width = 50
    ws.column_dimensions["C"].width = 15
    ws.column_dimensions["D"].width = 15
    ws.column_dimensions["E"].width = 12
    ws.column_dimensions["F"].width = 10

    buffer = io.BytesIO()
    wb.save(buffer)
    return buffer.getvalue()
