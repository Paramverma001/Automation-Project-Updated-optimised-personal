"""
Writer Agent – Phase 3 per doc. Generates DOCX and Excel with ALL vendor details.
Full automation: one Word/Excel pack has everything the vendor needs (price, dates, buyer,
category, quantity, eligibility, certificates, requirements, deviations) to reduce manual work.
"""

import io
import logging
from typing import Any, Dict, List, Optional

logger = logging.getLogger(__name__)


def generate_bid_docx(bid: Dict[str, Any], analysis: Dict[str, Any], compliance: Optional[Dict[str, Any]] = None) -> bytes:
    """
    Generate DOCX with ALL details vendor needs (per project doc).
    Includes: bid id, title, value, dates, buyer, category, quantity, requirements,
    eligibility, certificates (compliance), deviations. Reduces manual work.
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

    h = doc.add_heading("Vendor Bid Pack – Complete Details", 0)
    h.alignment = WD_ALIGN_PARAGRAPH.CENTER
    doc.add_paragraph("Auto-generated to reduce manual work. Use for your records and tender response.", style="Intense Quote")

    doc.add_paragraph()
    doc.add_heading("1. Bid at a glance", level=1)
    for label, key, default in [
        ("Bid ID", "bid_id", "id"),
        ("Title", "title", "bid_title"),
        ("Value / Price", "value", "bid_value"),
        ("Submission deadline", "end_date", "deadline"),
        ("Start date", "start_date", None),
        ("Buyer department", "buyer_dept", None),
        ("Buyer ministry", "buyer_ministry", None),
        ("Category", "category", None),
        ("Quantity", "quantity", None),
        ("Status", "status", None),
    ]:
        val = bid.get(key) or (bid.get(default) if default else None)
        if val is not None and str(val).strip():
            p = doc.add_paragraph()
            p.add_run(f"{label}: ").bold = True
            p.add_run(str(val)[:500])

    reqs = (analysis or {}).get("key_requirements", [])
    if reqs:
        doc.add_paragraph()
        doc.add_heading("2. Key requirements & mandatory documents", level=1)
        for r in reqs:
            doc.add_paragraph(str(r), style="List Bullet")

    if compliance:
        doc.add_paragraph()
        doc.add_heading("3. Eligibility & certificates (compliance)", level=1)
        p = doc.add_paragraph()
        p.add_run("Compliance status: ").bold = True
        p.add_run(str(compliance.get("status", "PENDING_REVIEW")))
        notes = compliance.get("eligibility_notes", [])
        if notes:
            doc.add_paragraph("Eligibility notes:", style="List Bullet")
            for n in notes:
                doc.add_paragraph(str(n)[:500], style="List Bullet")
        deviations = compliance.get("deviations", [])
        if deviations:
            doc.add_paragraph("Deviations:", style="List Bullet")
            for d in deviations:
                doc.add_paragraph(str(d)[:500], style="List Bullet")

    doc.add_paragraph()
    doc.add_paragraph("For the official bid document (PDF), use View/Download PDF in the portal.", style="Intense Quote")

    buffer = io.BytesIO()
    doc.save(buffer)
    return buffer.getvalue()


def generate_bid_pdf(bid: Dict[str, Any], analysis: Dict[str, Any], compliance: Optional[Dict[str, Any]] = None) -> bytes:
    """
    Generate PDF with bid details, key requirements, and compliance status using reportlab.
    Returns bytes (BytesIO.getvalue()). Handles missing data gracefully.
    """
    try:
        from reportlab.lib.pagesizes import A4
        from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
        from reportlab.lib.units import inch
        from reportlab.lib.colors import HexColor
        from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer
    except ImportError:
        logger.warning("reportlab not installed; cannot generate PDF")
        return b""

    def _safe(val, default: str = "—") -> str:
        if val is None: return default
        s = str(val).strip()
        if not s: return default
        s = s[:500]
        # Escape HTML for reportlab Paragraph
        for old, new in [("&", "&amp;"), ("<", "&lt;"), (">", "&gt;")]:
            s = s.replace(old, new)
        return s

    buffer = io.BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=A4, rightMargin=inch, leftMargin=inch, topMargin=inch, bottomMargin=inch)
    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        name="CustomTitle",
        parent=styles["Heading1"],
        fontSize=18,
        spaceAfter=12,
        textColor=HexColor("#1e3a5f"),
    )
    heading_style = ParagraphStyle(
        name="CustomHeading",
        parent=styles["Heading2"],
        fontSize=14,
        spaceBefore=16,
        spaceAfter=8,
        textColor=HexColor("#2c5282"),
    )

    story = []

    # Title: bid title
    title = _safe(bid.get("title") or bid.get("bid_title") or bid.get("tender_title"), "Bid")
    story.append(Paragraph(title, title_style))
    story.append(Spacer(1, 0.3 * inch))

    # Section: Bid Details
    story.append(Paragraph("Bid Details", heading_style))
    details = [
        ("ID", str(bid.get("id") or bid.get("bid_id") or bid.get("tender_id") or "-")),
        ("Value", bid.get("value") or bid.get("bid_value") or bid.get("estimated_value")),
        ("Deadline", bid.get("end_date") or bid.get("deadline") or bid.get("last_date")),
        ("Buyer department", bid.get("buyer_dept")),
        ("Ministry", bid.get("buyer_ministry")),
        ("Category", bid.get("category")),
        ("Quantity", bid.get("quantity")),
    ]
    for label, val in details:
        v = _safe(val)
        if v != "—":
            story.append(Paragraph(f"<b>{label}:</b> {v}", styles["Normal"]))
    story.append(Spacer(1, 0.2 * inch))

    # Section: Key Requirements
    story.append(Paragraph("Key Requirements", heading_style))
    reqs = (analysis or {}).get("key_requirements", [])
    if reqs:
        for r in reqs:
            story.append(Paragraph(f"• {_safe(r)}", styles["Normal"]))
    else:
        story.append(Paragraph("No requirements extracted. Run AI Analysis to extract key requirements.", styles["Normal"]))
    story.append(Spacer(1, 0.2 * inch))

    # Section: Compliance Status
    story.append(Paragraph("Compliance Status", heading_style))
    comp = compliance or {}
    status = _safe(comp.get("status"), "NOT_CHECKED")
    story.append(Paragraph(f"<b>Status:</b> {status}", styles["Normal"]))
    notes = comp.get("eligibility_notes", [])
    if notes:
        story.append(Paragraph("<b>Eligibility notes:</b>", styles["Normal"]))
        for n in notes:
            story.append(Paragraph(f"• {_safe(n)}", styles["Normal"]))
    deviations = comp.get("deviations", [])
    if deviations:
        story.append(Paragraph("<b>Deviations:</b>", styles["Normal"]))
        for d in deviations:
            story.append(Paragraph(f"• {_safe(d)}", styles["Normal"]))
    if not notes and not deviations:
        story.append(Paragraph("No eligibility notes or deviations recorded.", styles["Normal"]))

    doc.build(story)
    return buffer.getvalue()


def generate_compliance_excel(
    bid: Dict[str, Any],
    analysis: Dict[str, Any],
    compliance: Optional[Dict[str, Any]] = None,
) -> bytes:
    """
    Generate Excel with ALL vendor details in multiple sheets (per project doc).
    Sheet 1: Bid details (price, dates, buyer, category, quantity, etc.)
    Sheet 2: Requirements
    Sheet 3: Eligibility & certificates (notes, deviations)
    """
    try:
        from openpyxl import Workbook
        from openpyxl.styles import Font, Alignment
    except ImportError:
        logger.warning("openpyxl not installed; cannot generate Excel")
        return b""

    wb = Workbook()

    ws1 = wb.active
    ws1.title = "Bid details"
    details = [
        ("Bid ID", str(bid.get("id") or bid.get("bid_id") or bid.get("tender_id") or "-")),
        ("Title", (bid.get("title") or bid.get("bid_title") or "")[:300]),
        ("Value / Price", bid.get("value") or bid.get("bid_value") or bid.get("estimated_value")),
        ("Deadline", bid.get("end_date") or bid.get("deadline")),
        ("Start date", bid.get("start_date")),
        ("Buyer department", bid.get("buyer_dept")),
        ("Buyer ministry", bid.get("buyer_ministry")),
        ("Category", bid.get("category")),
        ("Quantity", bid.get("quantity")),
        ("Status", bid.get("status") or "Open"),
        ("Compliance status", (compliance or {}).get("status")),
    ]
    for row, (label, value) in enumerate(details, 1):
        ws1.cell(row=row, column=1, value=label).font = Font(bold=True)
        ws1.cell(row=row, column=2, value=value if value is not None else "")
    ws1.column_dimensions["A"].width = 22
    ws1.column_dimensions["B"].width = 50

    ws2 = wb.create_sheet("Requirements", 1)
    ws2.cell(row=1, column=1, value="Key requirements & mandatory documents").font = Font(bold=True)
    for row, r in enumerate((analysis or {}).get("key_requirements", []), 2):
        ws2.cell(row=row, column=1, value=str(r)[:500])
    ws2.column_dimensions["A"].width = 80

    ws3 = wb.create_sheet("Eligibility & certificates", 2)
    ws3.cell(row=1, column=1, value="Compliance status").font = Font(bold=True)
    ws3.cell(row=1, column=2, value=(compliance or {}).get("status") or "")
    ws3.cell(row=3, column=1, value="Eligibility notes").font = Font(bold=True)
    row = 4
    for n in (compliance or {}).get("eligibility_notes", []):
        ws3.cell(row=row, column=1, value=str(n)[:500])
        row += 1
    row += 1
    ws3.cell(row=row, column=1, value="Deviations").font = Font(bold=True)
    row += 1
    for d in (compliance or {}).get("deviations", []):
        ws3.cell(row=row, column=1, value=str(d)[:500])
        row += 1
    ws3.column_dimensions["A"].width = 80
    ws3.column_dimensions["B"].width = 20

    buffer = io.BytesIO()
    wb.save(buffer)
    return buffer.getvalue()


def generate_bids_summary_excel(bids: List[Dict[str, Any]]) -> bytes:
    """Export multiple bids as summary Excel (ID, title, value, deadline, status, category, etc.)."""
    try:
        from openpyxl import Workbook
        from openpyxl.styles import Font
    except ImportError:
        logger.warning("openpyxl not installed; cannot generate report")
        return b""

    wb = Workbook()
    ws = wb.active
    ws.title = "Bid Summary"
    headers = ["Bid ID", "Title", "Value", "Deadline", "Start date", "Status", "Category", "Buyer dept", "Analyzed"]
    for col, h in enumerate(headers, 1):
        cell = ws.cell(row=1, column=col, value=h)
        cell.font = Font(bold=True)
    row = 2
    for b in bids:
        ws.cell(row=row, column=1, value=str(b.get("bid_id") or b.get("id") or b.get("tender_id") or "-"))
        ws.cell(row=row, column=2, value=str(b.get("title") or b.get("bid_title") or "-")[:200])
        ws.cell(row=row, column=3, value=str(b.get("value") or b.get("bid_value") or "-"))
        ws.cell(row=row, column=4, value=str(b.get("end_date") or b.get("deadline") or "-"))
        ws.cell(row=row, column=5, value=str(b.get("start_date") or "-"))
        ws.cell(row=row, column=6, value=str(b.get("status") or "Open"))
        ws.cell(row=row, column=7, value=str(b.get("category") or "-"))
        ws.cell(row=row, column=8, value=str(b.get("buyer_dept") or "-")[:50])
        ws.cell(row=row, column=9, value="Yes" if b.get("ai_analysis") else "No")
        row += 1

    for col in range(1, 10):
        ws.column_dimensions[ws.cell(row=1, column=col).column_letter].width = max(12, 50 if col == 2 else 18)
    buffer = io.BytesIO()
    wb.save(buffer)
    return buffer.getvalue()
