"""
GeM Bid Crew – CrewAI agents: Scraper, Analyzer, Compliance.
All agents created with CrewAI (per doc).
"""

import json
import logging
from typing import Any, Dict, List

logger = logging.getLogger(__name__)


def _get_llm(openai_api_key: str, openai_org_id: str = ""):
    """Get LLM for CrewAI agents. Uses model name string; CrewAI uses OPENAI_API_KEY from env."""
    if not openai_api_key:
        return None
    import os
    os.environ["OPENAI_API_KEY"] = openai_api_key
    if openai_org_id:
        os.environ["OPENAI_ORG_ID"] = openai_org_id
    return "gpt-4o-mini"


def run_scraper_agent(keyword: str = "", max_pages: int = 3) -> List[Dict[str, Any]]:
    """
    Scraper agent (CrewAI): fetch bids from GeM.
    Uses GemFetchTool. Falls back to direct fetch if CrewAI unavailable.
    """
    try:
        from crewai import Agent, Task, Crew
        from app.agents.tools.gem_fetch_tool import GemFetchTool

        tool = GemFetchTool()
        agent = Agent(
            role="Senior GeM BidPlus Data Specialist",
            goal="Retrieve accurate, complete government tender data from GeM BidPlus (bidplus.gem.gov.in) for procurement analysis",
            backstory="""You are an expert at government e-procurement systems. You systematically fetch tender bids using the gem_bid_fetcher tool.
You always invoke the tool with the exact keyword provided and appropriate max_pages. You return the raw JSON array without modification.
You ensure no bids are missed and data integrity is preserved.""",
            tools=[tool],
            verbose=False,
        )
        task = Task(
            description="""Use the gem_bid_fetcher tool with keyword='{keyword}' and max_pages={max_pages}.
Return the complete raw JSON array of bid objects. Do not summarize or filter—return every bid exactly as fetched.
Each bid must include: id, title, description, end_date, value, source_url (or equivalent fields).""",
            expected_output="Complete JSON array of bid objects with id, title, description, end_date, value, source_url",
            agent=agent,
        )
        crew = Crew(agents=[agent], tasks=[task])
        result = crew.kickoff(inputs={"keyword": keyword, "max_pages": max_pages})
        output = str(result.raw) if hasattr(result, "raw") else str(result)
        for start in ["[", "```json\n[", "```\n["]:
            if start in output:
                idx = output.find(start)
                rest = output[idx:].replace("```json", "").replace("```", "")
                try:
                    return json.loads(rest.split("\n```")[0].strip())
                except json.JSONDecodeError:
                    pass
        return []
    except Exception as e:
        logger.warning(f"CrewAI scraper failed: {e}, using direct fetch")
        import asyncio
        from app.services.gem_bidplus_client import fetch_all_bids_paginated
        return asyncio.run(fetch_all_bids_paginated(keyword=keyword, max_pages=max_pages))


def run_analyzer_agent(bid: Dict[str, Any], openai_api_key: str = "", openai_org_id: str = "") -> Dict[str, Any]:
    """
    Analyzer agent (CrewAI): extract requirements from bid.
    Uses LLM when key set; else basic extraction.
    """
    title = bid.get("title") or bid.get("bid_title") or bid.get("tender_title") or ""
    desc = bid.get("description") or bid.get("bid_description") or ""
    text = f"Title: {title}\n\nDescription: {desc[:3000]}"

    analysis: Dict[str, Any] = {
        "bid_id": bid.get("id") or bid.get("bid_id") or bid.get("tender_id"),
        "title": title,
        "key_requirements": [],
        "summary": desc[:500] if desc else title,
        "agent_version": "crewai",
    }

    llm = _get_llm(openai_api_key, openai_org_id)
    if llm:
        try:
            from crewai import Agent, Task, Crew
            agent = Agent(
                role="Senior Government Tender Requirements Analyst",
                goal="Extract and structure all critical requirements, specifications, and eligibility criteria from government tender documents for bid preparation",
                backstory="""You are an expert procurement analyst with 10+ years in government tenders (GeM, CPWD, state PWDs).
You identify: technical specs, quantities, delivery timelines, eligibility (turnover, experience, registration), payment terms,
compliance requirements, and any mandatory documents. You output clear, actionable bullet points that a bid team can use.""",
                llm=llm,
                verbose=False,
            )
            task = Task(
                description=f"""Analyze this government tender and extract ALL key requirements as structured bullet points.

TENDER TEXT:
{text}

Extract and list:
1. Technical specifications (items, quantities, standards)
2. Eligibility criteria (turnover, experience, registration)
3. Delivery/performance timelines
4. Payment terms
5. Mandatory documents required
6. Any special conditions or deviations

Output: Clear bullet points (use - or •). Be specific. Include numbers, dates, and thresholds when present.
If information is missing, note it. Do not invent data.""",
                expected_output="Structured bullet list of technical specs, eligibility, timelines, payment terms, and mandatory documents",
                agent=agent,
            )
            crew = Crew(agents=[agent], tasks=[task])
            result = crew.kickoff()
            output = str(result.raw) if hasattr(result, "raw") else str(result)
            lines = [l.strip() for l in output.split("\n") if l.strip() and (l.strip().startswith(("-", "•", "*")) or len(l.strip()) > 20)]
            analysis["key_requirements"] = lines[:15] if lines else [title]
            analysis["ai_summary"] = output[:1000]
        except Exception as e:
            logger.warning(f"CrewAI analyzer failed: {e}")
            analysis["key_requirements"] = [title] if title else []
    else:
        analysis["key_requirements"] = [title] if title else []

    return analysis


def run_compliance_agent(bid: Dict[str, Any], analysis: Dict[str, Any], openai_api_key: str = "", openai_org_id: str = "") -> Dict[str, Any]:
    """
    Compliance agent (CrewAI): check eligibility and deviations.
    """
    result = {
        "bid_id": bid.get("id") or bid.get("bid_id") or analysis.get("bid_id"),
        "status": "PENDING_REVIEW",
        "eligibility_notes": [],
        "deviations": [],
        "agent_version": "crewai",
    }

    llm = _get_llm(openai_api_key, openai_org_id)
    if llm:
        try:
            from crewai import Agent, Task, Crew
            agent = Agent(
                role="Senior Government Tender Compliance Officer",
                goal="Assess bid eligibility against tender requirements, identify gaps and deviations, and provide actionable compliance recommendations",
                backstory="""You are a compliance expert for government procurement (GeM, CPWD, DGS&D). You evaluate bids against
eligibility criteria, technical specs, and mandatory requirements. You classify as PASS (fully compliant), REVIEW (minor gaps),
or FAIL (critical non-compliance). You provide specific, actionable notes for each finding.""",
                llm=llm,
                verbose=False,
            )
            task = Task(
                description=f"""Review this bid and its extracted requirements. Perform a compliance assessment.

BID TITLE: {analysis.get('title', '')}

EXTRACTED REQUIREMENTS:
{analysis.get('key_requirements', [])}

Assess and output:
1. STATUS: One of PASS / REVIEW / FAIL
   - PASS: All critical requirements appear met
   - REVIEW: Minor gaps or clarifications needed
   - FAIL: Critical eligibility or specification mismatch

2. ELIGIBILITY NOTES: Specific points on turnover, experience, registration, or other eligibility criteria

3. DEVIATIONS: Any technical or commercial deviations from the tender

4. RECOMMENDATIONS: Actionable next steps for the bid team

Be specific. Reference actual requirements when noting gaps. Do not be vague.""",
                expected_output="Status (PASS/REVIEW/FAIL), eligibility notes, deviations, and recommendations",
                agent=agent,
            )
            crew = Crew(agents=[agent], tasks=[task])
            res = crew.kickoff()
            output = str(res.raw) if hasattr(res, "raw") else str(res)
            out_upper = output.upper()
            if "FAIL" in out_upper:
                result["status"] = "FAIL"
            elif "REVIEW" in out_upper:
                result["status"] = "REVIEW"
            elif "PASS" in out_upper:
                result["status"] = "PASS"
            result["eligibility_notes"] = [output[:800]]
        except Exception as e:
            logger.warning(f"CrewAI compliance failed: {e}")

    return result
