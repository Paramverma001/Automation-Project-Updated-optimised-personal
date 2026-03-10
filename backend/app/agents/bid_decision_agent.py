"""
Bid Decision Agent – Go/No-Go recommendation for a single bid.

Uses:
- Bid metadata (title, value, deadline)
- AI analysis (key requirements, summary)
- Compliance result (status + notes)

If OPENAI_API_KEY is set, calls LLM for a richer decision; otherwise falls
back to simple rule-based logic using compliance status.
"""

import logging
from typing import Any, Dict, List, Optional

logger = logging.getLogger(__name__)


def _rule_based_decision(bid: Dict[str, Any], analysis: Dict[str, Any], compliance: Dict[str, Any]) -> Dict[str, Any]:
    """Fallback decision when no LLM is available."""
    status = (compliance or {}).get("status") or "NOT_CHECKED"
    status_upper = str(status).upper()

    label = "BORDERLINE"
    score = 60
    reasons: List[str] = []

    if status_upper in ("ELIGIBLE", "GREEN", "OK"):
        label = "GO"
        score = 85
        reasons.append("Compliance status is ELIGIBLE.")
    elif status_upper in ("NOT_ELIGIBLE", "RED"):
        label = "NO_GO"
        score = 20
        reasons.append("Compliance status is NOT_ELIGIBLE.")
    elif status_upper in ("NOT_CHECKED", "PENDING_REVIEW"):
        label = "BORDERLINE"
        score = 50
        reasons.append("Compliance has not been fully checked yet.")

    title = bid.get("title") or bid.get("bid_title") or ""
    if title:
        reasons.append(f"Title: {str(title)[:120]}")

    return {
        "label": label,
        "score": score,
        "reasons": reasons,
    }


async def run_bid_decision_agent(
    bid: Dict[str, Any],
    analysis: Dict[str, Any],
    compliance: Dict[str, Any],
    openai_api_key: Optional[str] = None,
    openai_org_id: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Decide whether this bid is GO / NO_GO / BORDERLINE.

    Returns:
        {
          "label": "GO" | "NO_GO" | "BORDERLINE",
          "score": int (0-100),
          "reasons": [str, ...]
        }
    """
    # Fallback if no key configured
    if not openai_api_key:
        return _rule_based_decision(bid, analysis, compliance)

    try:
        from openai import AsyncOpenAI

        client_kwargs: Dict[str, Any] = {"api_key": openai_api_key}
        if openai_org_id:
            client_kwargs["organization"] = openai_org_id
        client = AsyncOpenAI(**client_kwargs)

        title = bid.get("title") or bid.get("bid_title") or ""
        desc = bid.get("description") or bid.get("bid_description") or ""
        value = bid.get("value") or bid.get("estimated_value")
        deadline = bid.get("end_date") or bid.get("deadline")
        compliance_status = (compliance or {}).get("status") or "NOT_CHECKED"
        key_reqs = (analysis or {}).get("key_requirements") or []

        prompt = f"""
You are a tender decision assistant for GeM bids.

Given a bid, its analysis, and compliance status, decide if the organization
should pursue it. Consider:
- Compliance (eligibility and major red flags)
- High-level value/opportunity
- Obvious fit/misfit from the title/requirements

Return STRICT JSON with keys:
  "label": "GO" | "NO_GO" | "BORDERLINE"
  "score": integer 0-100 (higher = better fit / more recommended)
  "reasons": array of 2-5 short bullet-point reasons (strings)

Bid:
- Title: {title}
- Description: {desc[:1200]}
- Value (if any): {value}
- Deadline (if any): {deadline}

Compliance:
- Status: {compliance_status}
- Notes: {(compliance or {}).get('eligibility_notes') or []}
- Deviations: {(compliance or {}).get('deviations') or []}

Key requirements (from analysis):
{key_reqs}
"""

        resp = await client.chat.completions.create(
            model="gpt-4o-mini",
            messages=[{"role": "user", "content": prompt}],
        )
        text = (resp.choices[0].message.content or "").strip()
        import json

        # Handle possible markdown code fences
        if "```json" in text:
            text = text.split("```json", 1)[1].split("```", 1)[0].strip()
        elif "```" in text:
            text = text.split("```", 1)[1].split("```", 1)[0].strip()

        data = json.loads(text)
        label = str(data.get("label") or "").upper()
        if label not in ("GO", "NO_GO", "BORDERLINE"):
            # Normalize / fallback
            if "NO" in label:
                label = "NO_GO"
            elif "GO" in label:
                label = "GO"
            else:
                label = "BORDERLINE"
        score_raw = data.get("score", 60)
        try:
            score = max(0, min(100, int(score_raw)))
        except Exception:
            score = 60
        reasons = data.get("reasons") or []
        if not isinstance(reasons, list):
            reasons = [str(reasons)]

        return {
            "label": label,
            "score": score,
            "reasons": [str(r) for r in reasons][:8],
        }
    except Exception as e:
        logger.warning("Bid decision LLM failed: %s; falling back to rule-based logic", e)
        return _rule_based_decision(bid, analysis, compliance)

