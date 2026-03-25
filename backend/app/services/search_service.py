"""Global search across bids, responses, organizations, templates."""

import re
from typing import Any, Dict, List, Optional

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import MongoDB, Collections
from app.models.organization import Organization, OrganizationMember, MemberStatus
from app.services.bid_service import list_bids

LIMIT_PER_TYPE = 8


async def search_bids(q: str, organization_id: str, limit: int = LIMIT_PER_TYPE) -> List[Dict[str, Any]]:
    """Search bids by title, keyword, bid_id (scoped to organization)."""
    if not q or not q.strip() or not organization_id:
        return []
    results = await list_bids(keyword=q.strip(), limit=limit, organization_id=organization_id)
    return [
        {
            "type": "bid",
            "id": str(b.get("_id") or b.get("id") or ""),
            "title": b.get("title") or b.get("bid_title") or b.get("tender_title") or "Bid",
            "subtitle": b.get("keyword_searched") or b.get("id") or b.get("bid_id") or "",
            "url": f"/bids/{b.get('_id') or b.get('id')}",
        }
        for b in results
    ]


async def search_responses(
    q: str,
    user_id: str,
    organization_id: str,
    limit: int = LIMIT_PER_TYPE,
) -> List[Dict[str, Any]]:
    """Search responses by notes, status, or linked bid title (organization workspace)."""
    if not q or not organization_id:
        return []
    coll = MongoDB.get_collection(Collections.RESPONSES)
    coll_bids = MongoDB.get_collection(Collections.RAW_BIDS)
    safe_kw = re.escape(q.strip())
    regex = {"$regex": safe_kw, "$options": "i"}

    # 1) Bids matching q
    bid_cursor = coll_bids.find(
        {
            "$or": [
                {"keyword_searched": regex},
                {"title": regex},
                {"bid_title": regex},
                {"tender_title": regex},
            ]
        }
    ).limit(50)
    matching_bid_ids = []
    async for doc in bid_cursor:
        matching_bid_ids.append(str(doc["_id"]))
        if doc.get("id"):
            matching_bid_ids.append(str(doc["id"]))
        if doc.get("bid_id"):
            matching_bid_ids.append(str(doc["bid_id"]))

    # 2) Responses: user's responses where notes match OR bid_id in matching bids
    or_conds = [{"notes": regex}, {"status": regex}]
    if matching_bid_ids:
        or_conds.append({"bid_id": {"$in": matching_bid_ids}})

    cursor = (
        coll.find({"organization_id": str(organization_id), "$or": or_conds})
        .sort("updated_at", -1)
        .limit(limit)
    )
    results = []
    bid_cache = {}

    from app.services.bid_service import get_bid_by_id

    async for doc in cursor:
        bid_id = doc.get("bid_id")
        bid_title = ""
        if bid_id:
            if bid_id not in bid_cache:
                bid = await get_bid_by_id(bid_id, organization_id=organization_id)
                bid_cache[bid_id] = (bid.get("title") or bid.get("bid_title") or "") if bid else ""
            bid_title = bid_cache.get(bid_id, "")

        results.append({
            "type": "response",
            "id": str(doc["_id"]),
            "title": bid_title or doc.get("notes", "")[:80] or f"Response {str(doc['_id'])[:8]}",
            "subtitle": f"Status: {doc.get('status', 'draft')}",
            "url": "/responses",
        })
    return results


async def search_organizations(
    q: str,
    user_id: str,
    session: AsyncSession,
    limit: int = LIMIT_PER_TYPE,
) -> List[Dict[str, Any]]:
    """Search organizations by name (user must be member)."""
    if not q or not user_id:
        return []
    pattern = f"%{q.strip()}%"
    result = await session.execute(
        select(Organization)
        .join(OrganizationMember, Organization.id == OrganizationMember.organization_id)
        .where(
            OrganizationMember.user_id == str(user_id),
            OrganizationMember.status == MemberStatus.ACTIVE,
            Organization.name.ilike(pattern),
        )
        .limit(limit)
    )
    orgs = result.scalars().all()
    return [
        {
            "type": "organization",
            "id": str(o.id),
            "title": o.name,
            "subtitle": (o.organization_type.value if o.organization_type else "") or "",
            "url": "/organization",
        }
        for o in orgs
    ]


async def search_templates(q: str, limit: int = LIMIT_PER_TYPE) -> List[Dict[str, Any]]:
    """Search document templates by name or type."""
    if not q or not q.strip():
        return []
    coll = MongoDB.get_collection(Collections.DOCUMENT_TEMPLATES)
    safe_kw = re.escape(q.strip())
    regex = {"$regex": safe_kw, "$options": "i"}
    cursor = coll.find({"$or": [{"name": regex}, {"type": regex}]}).limit(limit)
    results = []
    async for doc in cursor:
        results.append({
            "type": "template",
            "id": str(doc["_id"]),
            "title": doc.get("name", "Template"),
            "subtitle": doc.get("type", ""),
            "url": "/reports",
        })
    return results


# Quick navigation targets when query matches page names
QUICK_LINKS = [
    {"label": "Dashboard", "keywords": ["dashboard", "home", "overview"], "url": "/dashboard"},
    {"label": "Bids", "keywords": ["bids", "tenders", "gem"], "url": "/bids"},
    {"label": "Responses", "keywords": ["responses", "quotes", "vendor"], "url": "/responses"},
    {"label": "Analytics", "keywords": ["analytics", "charts", "reports"], "url": "/analytics"},
    {"label": "Reports", "keywords": ["reports", "export"], "url": "/reports"},
    {"label": "Organization", "keywords": ["organization", "org", "company"], "url": "/organization"},
    {"label": "Settings", "keywords": ["settings", "preferences"], "url": "/settings"},
    {"label": "Help", "keywords": ["help", "support"], "url": "/help"},
]


def _get_quick_links(q: str) -> List[Dict[str, Any]]:
    """Return quick links when query matches page keywords."""
    if not q or not q.strip():
        return []
    ql = q.strip().lower()
    out = []
    for link in QUICK_LINKS:
        if any(ql in kw for kw in link["keywords"]) or any(kw in ql for kw in link["keywords"]):
            out.append({
                "type": "quick_link",
                "id": link["url"],
                "title": link["label"],
                "subtitle": "Go to page",
                "url": link["url"],
            })
    return out[:5]


async def global_search(
    q: str,
    user_id: str,
    organization_id: str,
    session: AsyncSession,
) -> Dict[str, Any]:
    """
    Search across bids, responses, organizations, templates.
    Returns grouped results and quick links.
    """
    if not q or not q.strip():
        return {"bids": [], "responses": [], "organizations": [], "templates": [], "quick_links": []}

    import asyncio
    bids_task = search_bids(q, organization_id)
    responses_task = search_responses(q, user_id, organization_id)
    orgs_task = search_organizations(q, user_id, session)
    templates_task = search_templates(q)

    bids, responses, orgs, templates = await asyncio.gather(
        bids_task, responses_task, orgs_task, templates_task
    )
    quick_links = _get_quick_links(q)

    return {
        "bids": bids,
        "responses": responses,
        "organizations": orgs,
        "templates": templates,
        "quick_links": quick_links,
    }
