"""
Infer tender document categories required by a bid from AI analysis + compliance + PDF text,
and compare with the user's tender vault (per workspace).
"""

import re
from typing import Any, Dict, List, Optional, Tuple

from app.schemas.tender_vault import TenderVaultCategory, tender_application_checklist

_LABELS: Dict[str, str] = {c.id: c.label for c in tender_application_checklist()}

# (category value, regex patterns) — matched against lowercased corpus; first wins for evidence line
_CATEGORY_SIGNALS: List[Tuple[str, List[str]]] = [
    (
        TenderVaultCategory.GST_CERTIFICATE.value,
        [
            r"gstin\b",
            r"gst\s*(registration|certificate|number|in)\b",
            r"goods\s+and\s+services\s+tax",
            r"mandatory\s+.*\bgst\b",
        ],
    ),
    (
        TenderVaultCategory.PAN_CARD.value,
        [
            r"\bpan\b",
            r"permanent\s+account\s+number",
            r"pan\s*card",
            r"company\s+pan",
        ],
    ),
    (
        TenderVaultCategory.COMPANY_REGISTRATION.value,
        [
            r"certificate\s+of\s+incorporation",
            r"\bllp\b",
            r"partnership\s+deed",
            r"shop\s+establishment",
            r"company\s+registration",
            r"firm\s+registration",
            r"memorandum\s+of\s+association",
            r"articles\s+of\s+association",
        ],
    ),
    (
        TenderVaultCategory.MSME_UDYAM.value,
        [
            r"\bmsme\b",
            r"udyam",
            r"micro\s+small\s+and\s+medium",
            r"mse\s+preference",
            r"mse\s+category",
            r"startup\s+india",  # often bundled with MSME-style bids
        ],
    ),
    (
        TenderVaultCategory.BANK_CANCELLED_CHEQUE.value,
        [
            r"cancelled\s+cheque",
            r"bank\s+account\s+proof",
            r"bank\s+details",
            r"ifsc",
            r"account\s+number\s+.*bank",
        ],
    ),
    (
        TenderVaultCategory.INCOME_TAX_RETURN.value,
        [
            r"income\s+tax\s+return",
            r"\bitr\b",
            r"tax\s+return",
            r"last\s+\d\s+years?\s+.*tax",
        ],
    ),
    (
        TenderVaultCategory.AUDITED_FINANCIALS.value,
        [
            r"audited\s+financial",
            r"balance\s+sheet",
            r"profit\s+(&|and)\s+loss",
            r"annual\s+turnover",
            r"financial\s+statement",
            r"ca\s+certificate",
        ],
    ),
    (
        TenderVaultCategory.DIGITAL_SIGNATURE.value,
        [
            r"digital\s+signature",
            r"\bdsc\b",
            r"class\s*3\s+certificate",
            r"e-?sign",
            r"cryptographic",
        ],
    ),
    (
        TenderVaultCategory.BID_SIGNATORY_AUTHORIZATION.value,
        [
            r"board\s+resolution",
            r"power\s+of\s+attorney",
            r"authorized\s+signator",
            r"signatory\s+authorization",
            r"authorised\s+signator",
        ],
    ),
    (
        TenderVaultCategory.TECHNICAL_BROCHURE.value,
        [
            r"technical\s+bid",
            r"technical\s+literature",
            r"catalogue",
            r"catalog\b",
            r"brochure",
            r"data\s*sheet",
            r"compliance\s+table",
            r"technical\s+specification",
        ],
    ),
    (
        TenderVaultCategory.PAST_EXPERIENCE.value,
        [
            r"past\s+experience",
            r"similar\s+work",
            r"work\s+order",
            r"completion\s+certificate",
            r"client\s+reference",
            r"years?\s+of\s+experience",
        ],
    ),
    (
        TenderVaultCategory.OEM_AUTHORIZATION.value,
        [
            r"\boem\b",
            r"original\s+equipment\s+manufacturer",
            r"dealership\s+authorization",
            r"manufacturer\s+authorization",
            r"authorized\s+dealer",
        ],
    ),
    (
        TenderVaultCategory.EMD_BANK_GUARANTEE.value,
        [
            r"\bemd\b",
            r"earnest\s+money",
            r"bid\s+security",
            r"bank\s+guarantee",
            r"fixed\s+deposit\s+receipt",
            r"bid\s+bond",
        ],
    ),
    (
        TenderVaultCategory.ISO_CERTIFICATIONS.value,
        [
            r"\biso\b\s*\d",
            r"\bbis\b",
            r"nabl\b",
            r"certification\s+required",
            r"quality\s+certificate",
            r"cmmi\b",
            r"isi\b",
        ],
    ),
    (
        TenderVaultCategory.OTHER.value,
        [
            r"mandatory\s+document",
            r"documents?\s+to\s+be\s+submitted",
            r"annexure\s+[ivx\d]",
            r"notarized\s+affidavit",
            r"undertaking\s+on",
        ],
    ),
]

_COMPILED: List[Tuple[str, List[re.Pattern]]] = [
    (cat, [re.compile(p, re.IGNORECASE) for p in pats])
    for cat, pats in _CATEGORY_SIGNALS
]


def _corpus_parts(analysis: Optional[Dict], compliance: Optional[Dict], bid_doc: Dict[str, Any]) -> Tuple[str, List[str]]:
    """Return lowercased blob for matching + human lines for evidence."""
    lines_out: List[str] = []
    chunks: List[str] = []

    if analysis:
        for r in analysis.get("key_requirements") or []:
            s = str(r).strip()
            if s:
                chunks.append(s)
                lines_out.extend([ln.strip() for ln in s.split("\n") if len(ln.strip()) > 12])
        for k in ("ai_summary", "summary"):
            t = analysis.get(k)
            if t:
                chunks.append(str(t))
                lines_out.extend([ln.strip() for ln in str(t).split("\n") if len(ln.strip()) > 12])

    if compliance:
        for k in ("eligibility_notes", "deviations"):
            for x in compliance.get(k) or []:
                s = str(x).strip()
                if s:
                    chunks.append(s)
                    lines_out.extend([ln.strip() for ln in s.split("\n") if len(ln.strip()) > 12])

    pdf = bid_doc.get("pdf_extracted_text") or ""
    if pdf:
        chunks.append(pdf[:35000])
        lines_out.extend([ln.strip() for ln in pdf.split("\n") if len(ln.strip()) > 20][:400])

    linked = bid_doc.get("linked_document_text") or ""
    if linked:
        chunks.append(linked[:20000])
        lines_out.extend([ln.strip() for ln in linked.split("\n") if len(ln.strip()) > 20][:200])

    blob = "\n".join(chunks).lower()
    # Dedupe lines, keep order
    seen = set()
    uniq_lines = []
    for ln in lines_out:
        key = ln[:200]
        if key not in seen:
            seen.add(key)
            uniq_lines.append(ln[:500])
    return blob, uniq_lines[:250]


def _first_evidence_line(patterns: List[re.Pattern], display_lines: List[str]) -> Tuple[Optional[str], List[str]]:
    signals: List[str] = []
    for ln in display_lines:
        low = ln.lower()
        for pat in patterns:
            m = pat.search(low)
            if m:
                span = m.group(0)[:120]
                if span and span not in signals:
                    signals.append(span)
                return ln[:280], signals
    return None, signals


def _confidence(signals: List[str], category: str) -> str:
    if len(signals) >= 2:
        return "high"
    if category == TenderVaultCategory.OTHER.value:
        return "low"
    return "medium"


def compute_document_readiness(
    bid_doc: Dict[str, Any],
    vault_docs: List[Dict[str, Any]],
) -> Dict[str, Any]:
    """
    Build required categories from text signals vs vault uploads.
    vault_docs: serialized tender vault rows (category, id, original_filename, ...).
    """
    analysis = bid_doc.get("ai_analysis") if isinstance(bid_doc.get("ai_analysis"), dict) else None
    compliance = bid_doc.get("compliance") if isinstance(bid_doc.get("compliance"), dict) else None

    vault_by_cat: Dict[str, List[Dict[str, Any]]] = {}
    for d in vault_docs or []:
        cat = (d.get("category") or "other").strip()
        vault_by_cat.setdefault(cat, []).append({
            "id": d.get("id"),
            "original_filename": d.get("original_filename") or "",
        })

    if not analysis and not compliance:
        return {
            "has_analysis": False,
            "message": "Run AI analysis on this bid to detect likely document requirements from the tender text.",
            "summary": {
                "required_count": 0,
                "covered_count": 0,
                "missing_count": 0,
                "coverage_percent": None,
            },
            "items": [],
            "vault_category_counts": {k: len(v) for k, v in vault_by_cat.items()},
        }

    blob, display_lines = _corpus_parts(analysis, compliance, bid_doc)
    if len(blob.strip()) < 30:
        return {
            "has_analysis": True,
            "message": "Analysis exists but text is too short to infer documents. Re-run analysis after PDF extraction.",
            "summary": {"required_count": 0, "covered_count": 0, "missing_count": 0, "coverage_percent": None},
            "items": [],
            "vault_category_counts": {k: len(v) for k, v in vault_by_cat.items()},
        }

    items: List[Dict[str, Any]] = []
    for cat, patterns in _COMPILED:
        matched_any = False
        all_signals: List[str] = []
        for pat in patterns:
            for m in pat.finditer(blob):
                matched_any = True
                g = m.group(0)
                if g and g.lower() not in [x.lower() for x in all_signals]:
                    all_signals.append(g[:100])
                if len(all_signals) >= 4:
                    break
            if len(all_signals) >= 4:
                break

        if not matched_any:
            continue

        evidence, line_signals = _first_evidence_line(patterns, display_lines)
        sigs = list(dict.fromkeys((all_signals or line_signals)[:5]))

        vault_files = vault_by_cat.get(cat, [])
        status = "covered" if vault_files else "missing"

        items.append({
            "category": cat,
            "label": _LABELS.get(cat, cat),
            "status": status,
            "confidence": _confidence(sigs, cat),
            "signals_matched": sigs[:5],
            "evidence": evidence,
            "vault_files": vault_files,
        })

    # De-duplicate if multiple patterns hit same category (already one row per cat)
    required_count = len(items)
    covered_count = sum(1 for i in items if i["status"] == "covered")
    missing_count = required_count - covered_count
    pct = int(round(100 * covered_count / required_count)) if required_count else None

    return {
        "has_analysis": True,
        "message": None,
        "summary": {
            "required_count": required_count,
            "covered_count": covered_count,
            "missing_count": missing_count,
            "coverage_percent": pct,
        },
        "items": items,
        "vault_category_counts": {k: len(v) for k, v in vault_by_cat.items()},
        "disclaimer": (
            "Document needs are inferred from tender text and AI analysis using keyword rules. "
            "They are indicative only—always verify against the official NIT and GeM checklist."
        ),
    }
