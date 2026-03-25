"""
Phase 4: Bid response workflow and vendor quote matrix.
Responses stored in MongoDB; vendor_quotes embedded in response doc.
"""

import logging
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from bson import ObjectId

from app.database import MongoDB, Collections
from app.services.bid_service import get_bid_by_id
from app.services.tender_vault_service import attach_vault_to_response
from app.agents.writer_agent import generate_bid_docx, generate_compliance_excel

logger = logging.getLogger(__name__)


def _serialize_doc(doc: Dict[str, Any]) -> Dict[str, Any]:
    """Convert MongoDB doc to API shape (id string, dates ISO)."""
    if not doc:
        return {}
    out = dict(doc)
    out["id"] = str(doc["_id"])
    out.pop("_id", None)
    for k in ("created_at", "updated_at", "compliance_check_at"):
        if out.get(k) and hasattr(out[k], "isoformat"):
            out[k] = out[k].isoformat()
    # Normalize embedded vendor_quotes
    for q in out.get("vendor_quotes") or []:
        if isinstance(q.get("id"), ObjectId):
            q["id"] = str(q["id"])
        if q.get("created_at") and hasattr(q["created_at"], "isoformat"):
            q["created_at"] = q["created_at"].isoformat()
    # Normalize embedded documents (if any)
    for d in out.get("documents") or []:
        if isinstance(d.get("id"), ObjectId):
            d["id"] = str(d["id"])
        if d.get("generated_at") and hasattr(d["generated_at"], "isoformat"):
            d["generated_at"] = d["generated_at"].isoformat()
    return out


async def create_response(
    bid_id: str,
    created_by_id: str,
    organization_id: str,
    payload: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """Create a new response for a bid. Returns created response."""
    bid = await get_bid_by_id(bid_id, organization_id=organization_id)
    if not bid:
        raise ValueError("Bid not found")
    pl = dict(payload or {})
    vault_raw = pl.pop("vault_document_ids", None)
    vault_ids: List[str] = []
    if isinstance(vault_raw, list):
        vault_ids = [str(x).strip() for x in vault_raw if x and str(x).strip()]

    coll = MongoDB.get_collection(Collections.RESPONSES)
    now = datetime.now(timezone.utc)
    doc = {
        "bid_id": bid_id,
        "created_by": created_by_id,
        "organization_id": str(organization_id),
        "status": pl.get("status", "draft"),
        "notes": pl.get("notes", ""),
        "vendor_quotes": [],
        "final_pricing": None,
        "compliance_check_at": None,
        "compliance_result": None,
        "documents": [],
        "tender_attachments": [],
        "created_at": now,
        "updated_at": now,
    }
    r = await coll.insert_one(doc)
    rid = r.inserted_id
    if vault_ids:
        attachments = await attach_vault_to_response(
            vault_ids,
            str(created_by_id),
            str(organization_id),
            str(rid),
        )
        if attachments:
            await coll.update_one({"_id": rid}, {"$set": {"tender_attachments": attachments}})
    saved = await coll.find_one({"_id": rid})
    return _serialize_doc(saved) if saved else _serialize_doc({**doc, "_id": rid})


async def list_responses(
    skip: int = 0,
    limit: int = 20,
    status: Optional[str] = None,
    organization_id: Optional[str] = None,
    user_id: Optional[str] = None,
) -> Dict[str, Any]:
    """List responses with optional status filter; scoped by organization when provided."""
    coll = MongoDB.get_collection(Collections.RESPONSES)
    q: Dict[str, Any] = {}
    if status and status.strip():
        q["status"] = status.strip()
    if organization_id:
        q["organization_id"] = str(organization_id)
    elif user_id:
        q["created_by"] = str(user_id)
    total = await coll.count_documents(q)
    cursor = coll.find(q).sort("updated_at", -1).skip(skip).limit(limit)
    items = [_serialize_doc(d) async for d in cursor]
    return {"data": items, "meta": {"total": total, "skip": skip, "limit": limit}}


async def list_responses_for_bid(bid_id: str, organization_id: str) -> Dict[str, Any]:
    """List all responses for a given bid within the organization workspace."""
    coll = MongoDB.get_collection(Collections.RESPONSES)
    cursor = coll.find({"bid_id": bid_id, "organization_id": str(organization_id)}).sort("created_at", -1)
    items = [_serialize_doc(d) async for d in cursor]
    return {"data": items}


async def get_response_by_id(response_id: str) -> Optional[Dict[str, Any]]:
    """Get single response by ID."""
    try:
        oid = ObjectId(response_id)
    except Exception:
        return None
    coll = MongoDB.get_collection(Collections.RESPONSES)
    doc = await coll.find_one({"_id": oid})
    return _serialize_doc(doc) if doc else None


async def update_response(
    response_id: str,
    updates: Dict[str, Any],
) -> Optional[Dict[str, Any]]:
    """Update response (status, notes). Returns updated doc."""
    allowed = {"status", "notes", "updated_at"}
    to_set = {k: v for k, v in updates.items() if k in allowed}
    if not to_set:
        to_set = {"updated_at": datetime.now(timezone.utc)}
    else:
        to_set["updated_at"] = datetime.now(timezone.utc)
    try:
        oid = ObjectId(response_id)
    except Exception:
        return None
    coll = MongoDB.get_collection(Collections.RESPONSES)
    result = await coll.update_one({"_id": oid}, {"$set": to_set})
    if result.modified_count == 0 and result.matched_count == 0:
        return None
    return await get_response_by_id(response_id)


async def delete_response(response_id: str) -> bool:
    """Delete response by ID."""
    try:
        oid = ObjectId(response_id)
    except Exception:
        return False
    coll = MongoDB.get_collection(Collections.RESPONSES)
    result = await coll.delete_one({"_id": oid})
    return result.deleted_count > 0


# ---------- Vendor quotes (embedded in response) ----------


async def get_vendor_quotes(response_id: str) -> List[Dict[str, Any]]:
    """Get vendor_quotes array from response."""
    resp = await get_response_by_id(response_id)
    if not resp:
        return []
    quotes = resp.get("vendor_quotes") or []
    for q in quotes:
        if isinstance(q.get("id"), ObjectId):
            q["id"] = str(q["id"])
    return quotes


async def add_vendor_quote(
    response_id: str,
    quote_data: Dict[str, Any],
) -> Optional[Dict[str, Any]]:
    """Append a vendor quote to the response."""
    try:
        oid = ObjectId(response_id)
    except Exception:
        return None
    coll = MongoDB.get_collection(Collections.RESPONSES)
    doc = await coll.find_one({"_id": oid})
    if not doc:
        return None
    quote_id = ObjectId()
    entry = {
        "id": quote_id,
        "vendor_name": quote_data.get("vendor_name", ""),
        "amount": quote_data.get("amount"),
        "currency": quote_data.get("currency", "INR"),
        "validity_days": quote_data.get("validity_days"),
        "notes": quote_data.get("notes", ""),
        "created_at": datetime.now(timezone.utc),
    }
    await coll.update_one(
        {"_id": oid},
        {
            "$push": {"vendor_quotes": entry},
            "$set": {"updated_at": datetime.now(timezone.utc)},
        },
    )
    out = dict(entry)
    out["id"] = str(quote_id)
    out["created_at"] = entry["created_at"].isoformat()
    return out


async def finalize_pricing(
    response_id: str,
    pricing_data: Dict[str, Any],
) -> Optional[Dict[str, Any]]:
    """Set final_pricing on response (selected vendor / total)."""
    try:
        oid = ObjectId(response_id)
    except Exception:
        return None
    coll = MongoDB.get_collection(Collections.RESPONSES)
    to_set = {
        "final_pricing": {
            "selected_vendor_index": pricing_data.get("selected_vendor_index"),
            "selected_vendor_id": pricing_data.get("selected_vendor_id"),
            "total_amount": pricing_data.get("total_amount"),
            "currency": pricing_data.get("currency", "INR"),
            "finalized_at": datetime.now(timezone.utc),
        },
        "updated_at": datetime.now(timezone.utc),
    }
    result = await coll.update_one({"_id": oid}, {"$set": to_set})
    if result.matched_count == 0:
        return None
    return await get_response_by_id(response_id)


# ---------- Compliance (uses bid analysis + compliance) ----------


async def check_compliance(response_id: str) -> Optional[Dict[str, Any]]:
    """Re-fetch bid compliance and store snapshot on response. Returns compliance result."""
    resp = await get_response_by_id(response_id)
    if not resp:
        return None
    bid_id = resp.get("bid_id")
    org_id = resp.get("organization_id")
    bid = await get_bid_by_id(bid_id, organization_id=org_id) if org_id else await get_bid_by_id(bid_id)
    if not bid:
        return None
    raw_coll = MongoDB.get_collection(Collections.RAW_BIDS)
    try:
        raw_q: Dict[str, Any] = {"_id": ObjectId(bid_id)}
        if org_id:
            raw_q["organization_ids"] = str(org_id)
        raw_doc = await raw_coll.find_one(raw_q)
    except Exception:
        return None
    compliance = (raw_doc or {}).get("compliance") or {}
    result = {
        "status": compliance.get("status", "NOT_CHECKED"),
        "eligibility_notes": compliance.get("eligibility_notes", []),
        "deviations": compliance.get("deviations", []),
    }
    coll = MongoDB.get_collection(Collections.RESPONSES)
    now = datetime.now(timezone.utc)
    await coll.update_one(
        {"_id": ObjectId(response_id)},
        {"$set": {"compliance_result": result, "compliance_check_at": now, "updated_at": now}},
    )
    return result


async def get_compliance_report(response_id: str) -> Optional[Dict[str, Any]]:
    """Get stored compliance snapshot for response."""
    resp = await get_response_by_id(response_id)
    if not resp:
        return None
    r = resp.get("compliance_result")
    if r:
        return r
    return await check_compliance(response_id)


# ---------- Document generation (reuse writer_agent) ----------


async def _get_bid_analysis_compliance(bid_id: str, organization_id: Optional[str] = None) -> tuple:
    """Fetch bid doc with analysis and compliance from raw_bids."""
    coll = MongoDB.get_collection(Collections.RAW_BIDS)
    try:
        q: Dict[str, Any] = {"_id": ObjectId(bid_id)}
        if organization_id:
            q["organization_ids"] = str(organization_id)
        doc = await coll.find_one(q)
    except Exception:
        return {}, {}, {}
    if not doc:
        return {}, {}, {}
    bid = {k: v for k, v in doc.items() if k not in ("_id", "ai_analysis", "compliance")}
    return bid, doc.get("ai_analysis") or {}, doc.get("compliance") or {}


async def generate_technical_bid_doc(response_id: str) -> Optional[bytes]:
    """Generate DOCX for response's bid. Returns bytes or None."""
    resp = await get_response_by_id(response_id)
    if not resp:
        return None
    bid, analysis, compliance = await _get_bid_analysis_compliance(
        resp["bid_id"],
        organization_id=resp.get("organization_id"),
    )
    if not bid:
        return None
    return generate_bid_docx(bid, analysis, compliance)


async def generate_compliance_excel_for_response(response_id: str) -> Optional[bytes]:
    """Generate compliance Excel for response's bid."""
    resp = await get_response_by_id(response_id)
    if not resp:
        return None
    bid, analysis, compliance = await _get_bid_analysis_compliance(
        resp["bid_id"],
        organization_id=resp.get("organization_id"),
    )
    if not bid:
        return None
    return generate_compliance_excel(bid, analysis, compliance)


async def record_generated_document(
    response_id: str,
    doc_type: str,
    path_or_name: str,
) -> None:
    """Append to response.documents (for listing)."""
    try:
        oid = ObjectId(response_id)
    except Exception:
        return
    coll = MongoDB.get_collection(Collections.RESPONSES)
    entry = {"type": doc_type, "path": path_or_name, "generated_at": datetime.now(timezone.utc), "doc_status": "draft"}
    await coll.update_one(
        {"_id": oid},
        {"$push": {"documents": entry}, "$set": {"updated_at": datetime.now(timezone.utc)}},
    )


async def get_response_documents(response_id: str) -> List[Dict[str, Any]]:
    """List generated documents for response."""
    resp = await get_response_by_id(response_id)
    if not resp:
        return []
    docs = resp.get("documents") or []
    for d in docs:
        if d.get("generated_at") and hasattr(d["generated_at"], "isoformat"):
            d["generated_at"] = d["generated_at"].isoformat()
    return docs


async def set_document_status(response_id: str, doc_index: int, status: str) -> bool:
    """Set doc_status (draft|approved) for a document by index. Returns True if updated."""
    if status not in ("draft", "approved"):
        return False
    try:
        oid = ObjectId(response_id)
    except Exception:
        return False
    coll = MongoDB.get_collection(Collections.RESPONSES)
    resp = await coll.find_one({"_id": oid})
    if not resp:
        return False
    docs = resp.get("documents") or []
    if doc_index < 0 or doc_index >= len(docs):
        return False
    result = await coll.update_one(
        {"_id": oid},
        {"$set": {f"documents.{doc_index}.doc_status": status, "updated_at": datetime.now(timezone.utc)}},
    )
    return result.modified_count > 0
