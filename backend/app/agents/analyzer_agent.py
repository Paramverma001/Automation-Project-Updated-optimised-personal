"""
Bid Analyzer Agent – per doc Section 5.2.2.
Analyzes bid requirements, extracts key specs, produces structured analysis.
Uses OpenAI when OPENAI_API_KEY is set.
"""

import logging
from typing import Any, Dict, List, Optional

logger = logging.getLogger(__name__)


async def run_analyzer_agent(bid: Dict[str, Any], openai_api_key: Optional[str] = None) -> Dict[str, Any]:
    """
    Analyzer agent: analyze single bid, return structured analysis.
    If openai_api_key set, uses LLM for richer analysis; else returns basic extraction.
    """
    title = bid.get("title") or bid.get("bid_title") or bid.get("tender_title") or ""
    desc = bid.get("description") or bid.get("bid_description") or ""

    analysis: Dict[str, Any] = {
        "bid_id": bid.get("id") or bid.get("bid_id") or bid.get("tender_id"),
        "title": title,
        "key_requirements": [],
        "summary": desc[:500] if desc else title,
        "agent_version": "1.0",
    }

    if openai_api_key:
        try:
            from openai import AsyncOpenAI
            client = AsyncOpenAI(api_key=openai_api_key)
            prompt = f"Analyze this government tender. Extract key requirements as bullet points.\n\nTitle: {title}\nDescription: {desc[:2000]}"
            resp = await client.chat.completions.create(
                model="gpt-4o-mini",
                messages=[{"role": "user", "content": prompt}],
            )
            text = resp.choices[0].message.content or ""
            analysis["key_requirements"] = [line.strip() for line in text.split("\n") if line.strip().startswith(("-", "•", "*"))]
            if not analysis["key_requirements"]:
                analysis["key_requirements"] = [p.strip() for p in text.split("\n") if len(p.strip()) > 20]
            analysis["ai_summary"] = text[:1000]
        except Exception as e:
            logger.warning(f"Analyzer LLM failed: {e}, using basic extraction")
            analysis["key_requirements"] = [title] if title else []

    return analysis
