"""
GeM Bid Crew – Agents: Scraper, Analyzer, Compliance.
Uses OpenAI API directly (CrewAI is incompatible with Python 3.14).
"""

import json
import logging
import re
from typing import Any, Dict, List

from openai import OpenAI

logger = logging.getLogger(__name__)

MODEL = "gpt-4o-mini"


def _get_client(api_key: str, org_id: str = ""):
    if not api_key:
        return None
    kwargs = {"api_key": api_key, "timeout": 120.0}  # 2 min for analysis (can take 1-2 min)
    if org_id:
        kwargs["organization"] = org_id
    return OpenAI(**kwargs)


def _chat(client: OpenAI, system: str, user: str, max_tokens: int = 2000) -> str:
    resp = client.chat.completions.create(
        model=MODEL,
        messages=[
            {"role": "system", "content": system},
            {"role": "user", "content": user},
        ],
        max_tokens=max_tokens,
        temperature=0.3,
    )
    return resp.choices[0].message.content or ""


def run_scraper_agent(keyword: str = "", max_pages: int = 3) -> List[Dict[str, Any]]:
    """Scraper: fetch bids from GeM. Uses direct HTTP fetch (no LLM needed)."""
    try:
        import asyncio
        from app.services.gem_bidplus_client import fetch_all_bids_paginated
        loop = asyncio.new_event_loop()
        try:
            return loop.run_until_complete(fetch_all_bids_paginated(keyword=keyword, max_pages=max_pages))
        finally:
            loop.close()
    except Exception as e:
        logger.error(f"Scraper agent failed: {e}")
        return []


def run_analyzer_agent(bid: Dict[str, Any], openai_api_key: str = "", openai_org_id: str = "") -> Dict[str, Any]:
    """Analyzer: extract requirements, specs, eligibility from bid text using OpenAI."""
    title = bid.get("title") or bid.get("bid_title") or bid.get("tender_title") or ""
    desc = bid.get("description") or bid.get("bid_description") or ""
    pdf_text = bid.get("pdf_extracted_text") or ""
    linked_text = bid.get("linked_document_text") or ""

    analysis: Dict[str, Any] = {
        "bid_id": bid.get("id") or bid.get("bid_id") or bid.get("tender_id"),
        "title": title,
        "key_requirements": [],
        "summary": desc[:500] if desc else title,
        "agent_version": "openai-direct",
    }

    client = _get_client(openai_api_key, openai_org_id)
    if not client:
        analysis["key_requirements"] = [title] if title else []
        analysis["error"] = "OpenAI API key not configured. Set OPENAI_API_KEY in .env."
        return analysis

    text_parts = [f"Title: {title}", f"Description: {desc[:3000]}"]
    if pdf_text:
        text_parts.append(f"--- BID PDF TEXT ---\n{pdf_text[:80000]}")
    if linked_text:
        text_parts.append(f"--- LINKED DOCUMENTS ---\n{linked_text[:40000]}")
    tender_text = "\n\n".join(text_parts)

    system = (
        "You are a senior government procurement analyst with 10+ years in GeM, CPWD, and state PWD tenders. "
        "You extract every specific requirement from tender documents — technical specs, eligibility, timelines, "
        "payment terms, mandatory documents. You are precise: you use exact numbers, dates, and thresholds from the text."
    )

    user_prompt = f"""Analyze this government tender and extract ALL key requirements as structured bullet points.

TENDER TEXT:
{tender_text}

Extract:
1. Technical specifications (item names, quantities, standards — exact values)
2. Eligibility criteria (turnover, experience, registration — exact figures)
3. Delivery/performance timelines (exact dates)
4. Payment terms
5. Mandatory documents required
6. Special conditions or deviations

Output ONLY bullet points starting with - on each line. Be specific. Include numbers, dates, thresholds.
Do NOT write "To be confirmed" if the information appears anywhere above. Do not invent data."""

    try:
        output = _chat(client, system, user_prompt, max_tokens=2000)
        lines = [
            l.strip() for l in output.split("\n")
            if l.strip() and (l.strip().startswith(("-", "•", "*")) or len(l.strip()) > 20)
        ]
        raw = lines[:20] if lines else [title]
        analysis["key_requirements"] = _format_requirements(raw)
        analysis["ai_summary"] = output[:1000]
    except Exception as e:
        logger.error(f"Analyzer agent failed: {e}")
        analysis["key_requirements"] = [title] if title else []
        analysis["error"] = f"Analysis error: {str(e)[:200]}"

    return analysis


def _format_requirements(requirements: List[str]) -> List[str]:
    out = []
    for r in requirements:
        s = str(r).strip()
        if not s:
            continue
        s = re.sub(r"^[-•*]\s*", "", s).strip()
        if s:
            out.append(f"• {s[:500]}")
    return out[:25]


def run_compliance_agent(bid: Dict[str, Any], analysis: Dict[str, Any], openai_api_key: str = "", openai_org_id: str = "") -> Dict[str, Any]:
    """Compliance: check eligibility, deviations, and provide recommendations using OpenAI."""
    result = {
        "bid_id": bid.get("id") or bid.get("bid_id") or analysis.get("bid_id"),
        "status": "PENDING_REVIEW",
        "eligibility_notes": [],
        "deviations": [],
        "agent_version": "openai-direct",
    }

    client = _get_client(openai_api_key, openai_org_id)
    if not client:
        result["eligibility_notes"] = ["OpenAI API key not configured. Set OPENAI_API_KEY in .env."]
        return result

    reqs_text = "\n".join(str(r) for r in (analysis.get("key_requirements") or [])[:20])
    pdf_text = (bid.get("pdf_extracted_text") or "")[:50000]

    system = (
        "You are a senior government tender compliance officer with expertise in GeM, CPWD, and DGS&D procurement. "
        "You assess bid eligibility against requirements, identify gaps and deviations, and provide actionable recommendations. "
        "You classify bids as PASS (fully compliant), REVIEW (minor gaps), or FAIL (critical non-compliance)."
    )

    user_prompt = f"""Review this government tender bid and perform a compliance assessment.

BID TITLE: {analysis.get('title', '')}

EXTRACTED REQUIREMENTS:
{reqs_text}

{('PDF TEXT:' + chr(10) + pdf_text) if pdf_text else ''}

Output in EXACTLY this format:

STATUS: [PASS or REVIEW or FAIL]

ELIGIBILITY NOTES:
- [specific point about turnover/experience/registration]
- [specific point about certifications]
- [specific point about mandatory documents]

DEVIATIONS:
- [gap 1]
- [gap 2]

RECOMMENDATIONS:
- [action item 1]
- [action item 2]

Rules:
- STATUS must be exactly one word: PASS, REVIEW, or FAIL
- Each bullet must be on its own line starting with -
- Be specific with numbers, dates, thresholds from the tender
- Do NOT combine everything into one paragraph
- Separate each section with a blank line"""

    try:
        output = _chat(client, system, user_prompt, max_tokens=1500)
        parsed = _parse_compliance_output(output)
        result["status"] = parsed["status"]
        result["eligibility_notes"] = parsed["eligibility_notes"]
        result["deviations"] = parsed["deviations"]
        result["raw_output"] = output[:2000]
    except Exception as e:
        logger.error(f"Compliance agent failed: {e}")
        result["eligibility_notes"] = [f"Compliance check error: {str(e)[:200]}. Re-run analysis to try again."]
        result["status"] = "REVIEW"

    return result


def _parse_compliance_output(output: str) -> Dict[str, Any]:
    """Parse structured compliance output into status, eligibility_notes, and deviations."""
    lines = output.strip().split("\n")
    status = "REVIEW"
    eligibility = []
    deviations = []
    recommendations = []

    status_match = re.search(r"STATUS\s*[:=]\s*(PASS|REVIEW|FAIL)", output, re.IGNORECASE)
    if status_match:
        status = status_match.group(1).upper()

    section = None
    for line in lines:
        stripped = line.strip()
        if not stripped:
            continue
        lower = stripped.lower()

        if re.match(r"^(?:\d+\.?\s*)?(?:eligibility|eligib)", lower):
            section = "elig"
            continue
        elif re.match(r"^(?:\d+\.?\s*)?(?:deviation|gap)", lower):
            section = "dev"
            continue
        elif re.match(r"^(?:\d+\.?\s*)?(?:recommendation|action|next\s*step)", lower):
            section = "rec"
            continue
        elif re.match(r"^(?:\d+\.?\s*)?status\s*[:=]", lower):
            section = None
            continue

        if stripped.startswith(("-", "•", "*")) or re.match(r"^\d+\.", stripped):
            bullet = re.sub(r"^[-•*]\s*|\d+\.\s*", "", stripped).strip()
            if len(bullet) < 5:
                continue
            if section == "elig":
                eligibility.append(bullet)
            elif section == "dev":
                deviations.append(bullet)
            elif section == "rec":
                recommendations.append(bullet)
            elif not section:
                eligibility.append(bullet)
        elif section == "elig" and len(stripped) > 15:
            eligibility.append(stripped)
        elif section == "dev" and len(stripped) > 15:
            deviations.append(stripped)
        elif section == "rec" and len(stripped) > 15:
            recommendations.append(stripped)

    if not eligibility and not deviations:
        chunks = re.split(r"\n{2,}", output.strip())
        for chunk in chunks:
            c = chunk.strip()
            if c and len(c) > 20 and not re.search(r"status\s*[:=]", c, re.IGNORECASE):
                eligibility.append(c[:400])

    if recommendations:
        deviations.extend([f"[Action] {r}" for r in recommendations[:5]])

    return {
        "status": status,
        "eligibility_notes": eligibility[:10],
        "deviations": deviations[:10],
    }
