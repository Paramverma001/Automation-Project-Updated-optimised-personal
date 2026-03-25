"""Reports API – generate and download bid reports."""

import re
from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import Response

from app.api.v1.auth import current_active_user
from app.api.deps.organization import get_active_organization_id
from app.models.user import User
from app.database import MongoDB, Collections
from app.agents.writer_agent import generate_bids_summary_excel

router = APIRouter(prefix="/reports", tags=["Reports"])


@router.get("/summary")
async def download_summary_report(
    format: str = Query("excel", pattern="^(excel|xlsx)$"),
    keyword: Optional[str] = None,
    limit: int = Query(100, ge=1, le=500),
    current_user: User = Depends(current_active_user),
):
    """
    Generate and download bid summary report.
    format: excel (default)
    keyword: filter by keyword (optional)
    limit: max bids to include (default 100)
    """
    coll = MongoDB.get_collection(Collections.RAW_BIDS)
    q: dict = {"organization_ids": active_org_id}
    if keyword and keyword.strip():
        safe_kw = re.escape(keyword.strip())
        q = {
            "$and": [
                {"organization_ids": active_org_id},
                {
                    "$or": [
                        {"keyword_searched": {"$regex": safe_kw, "$options": "i"}},
                        {"title": {"$regex": safe_kw, "$options": "i"}},
                        {"bid_title": {"$regex": safe_kw, "$options": "i"}},
                    ]
                },
            ]
        }
    cursor = coll.find(q).sort("scraped_at", -1).limit(limit)
    bids = []
    async for doc in cursor:
        d = dict(doc)
        d["bid_id"] = d.get("id") or d.get("bid_id") or d.get("tender_id") or str(d.get("_id", ""))
        d["title"] = d.get("title") or d.get("bid_title") or d.get("tender_title")
        d["value"] = d.get("value") or d.get("bid_value")
        d["end_date"] = d.get("end_date") or d.get("deadline")
        d["status"] = d.get("status") or "Open"
        d["ai_analysis"] = bool(d.get("ai_analysis"))
        bids.append(d)

    content = generate_bids_summary_excel(bids)
    if not content:
        raise HTTPException(status_code=500, detail="Report generation failed")

    ts = datetime.now().strftime("%Y%m%d_%H%M")
    filename = f"bid_summary_report_{ts}.xlsx"
    return Response(
        content=content,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
