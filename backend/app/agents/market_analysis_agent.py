"""
Phase 6: Market analysis agent.
Consumes aggregated bid/response statistics and optionally LLM to produce
market summary and recommendations.
"""

import logging
from typing import Any, Dict, Optional

logger = logging.getLogger(__name__)


async def run_market_analysis_agent(
    stats: Dict[str, Any],
    openai_api_key: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Produce market analysis from aggregated stats.
    If openai_api_key is set, uses LLM for narrative summary and recommendations;
    otherwise returns structured summary from stats only.
    """
    total_bids = stats.get("total_bids", 0)
    analyzed = stats.get("analyzed_count", 0)
    last_7d = stats.get("bids_last_7_days", 0)
    by_compliance = stats.get("by_compliance_status") or {}
    category_insights = stats.get("category_insights") or []
    win_loss = stats.get("win_loss") or {}
    financial = stats.get("financial_summary") or {}

    summary_parts = [
        f"Total bids in system: {total_bids}; analyzed: {analyzed}.",
        f"Bids in last 7 days: {last_7d}.",
    ]
    if by_compliance:
        summary_parts.append(
            "Compliance breakdown: " + ", ".join(f"{k}: {v}" for k, v in by_compliance.items())
        )
    if category_insights:
        top = category_insights[:5]
        summary_parts.append(
            "Top categories: " + ", ".join(f"{c.get('keyword', '')} ({c.get('count', 0)})" for c in top)
        )
    if win_loss:
        summary_parts.append(
            f"Response outcomes: submitted {win_loss.get('submitted', 0)}, won {win_loss.get('won', 0)}, lost {win_loss.get('lost', 0)}."
        )
    if financial.get("total_value"):
        summary_parts.append(f"Total finalized value: {financial.get('currency', 'INR')} {financial.get('total_value')}.")

    summary = " ".join(summary_parts)
    recommendations = [
        "Keep crawl keywords aligned with your target categories.",
        "Run compliance check before submitting responses.",
        "Review category insights to prioritize high-opportunity areas.",
    ]

    if openai_api_key:
        try:
            from openai import AsyncOpenAI
            client = AsyncOpenAI(api_key=openai_api_key)
            prompt = f"""Based on these market stats for a GeM bid platform, write a short market summary (2-3 sentences) and 2-3 actionable recommendations.

Stats:
{summary}

Respond in JSON with keys: "summary" (string), "recommendations" (array of strings)."""
            resp = await client.chat.completions.create(
                model="gpt-4o-mini",
                messages=[{"role": "user", "content": prompt}],
            )
            text = (resp.choices[0].message.content or "").strip()
            if text:
                import json
                # Handle markdown code block
                if "```json" in text:
                    text = text.split("```json")[1].split("```")[0].strip()
                elif "```" in text:
                    text = text.split("```")[1].split("```")[0].strip()
                data = json.loads(text)
                summary = data.get("summary", summary)
                recommendations = data.get("recommendations", recommendations)
        except Exception as e:
            logger.warning("Market analysis LLM failed: %s; using rule-based summary", e)

    return {
        "summary": summary,
        "recommendations": recommendations,
        "statistics_snapshot": {
            "total_bids": total_bids,
            "analyzed_count": analyzed,
            "bids_last_7_days": last_7d,
        },
    }
