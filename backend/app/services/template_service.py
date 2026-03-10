"""Template service – CRUD for document templates in MongoDB."""

import logging
from typing import Any, Dict, List, Optional

from bson import ObjectId
from pymongo import ReturnDocument
from fastapi import HTTPException, status

from app.database import MongoDB, Collections

logger = logging.getLogger(__name__)

VALID_TEMPLATE_TYPES = frozenset({"technical_bid", "compliance", "financial"})
MAX_NAME_LENGTH = 200


def _serialize_doc(doc: Dict[str, Any]) -> Dict[str, Any]:
    """Serialize MongoDB doc: _id -> id (string)."""
    if not doc:
        return doc
    out = dict(doc)
    if "_id" in out:
        out["id"] = str(out.pop("_id"))
    return out


def _sanitize_name(name: str) -> str:
    """Strip whitespace and truncate to max length."""
    if not isinstance(name, str):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="name must be a string")
    sanitized = name.strip()
    if not sanitized:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="name is required")
    if len(sanitized) > MAX_NAME_LENGTH:
        sanitized = sanitized[:MAX_NAME_LENGTH]
    return sanitized


def _validate_type(template_type: str) -> str:
    """Validate template type is in allowed enum."""
    if not isinstance(template_type, str):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="type must be a string")
    t = template_type.strip().lower()
    if t not in VALID_TEMPLATE_TYPES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"type must be one of: {', '.join(sorted(VALID_TEMPLATE_TYPES))}",
        )
    return t


async def list_templates() -> List[Dict[str, Any]]:
    """List all templates from MongoDB document_templates collection."""
    coll = MongoDB.get_collection(Collections.DOCUMENT_TEMPLATES)
    cursor = coll.find({})
    docs = await cursor.to_list(length=500)
    return [_serialize_doc(d) for d in docs]


async def get_template(template_id: str) -> Optional[Dict[str, Any]]:
    """Get one template by _id."""
    if not template_id:
        return None
    try:
        oid = ObjectId(template_id)
    except Exception:
        return None
    coll = MongoDB.get_collection(Collections.DOCUMENT_TEMPLATES)
    doc = await coll.find_one({"_id": oid})
    return _serialize_doc(doc) if doc else None


async def create_template(data: dict) -> Dict[str, Any]:
    """Insert template with validation. name required, type in allowed enum."""
    name = data.get("name")
    if not name:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="name is required")
    name = _sanitize_name(name)
    template_type = data.get("type")
    if not template_type:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="type is required")
    template_type = _validate_type(template_type)

    doc = {
        "name": name,
        "type": template_type,
        "sections": data.get("sections") or [],
    }
    if not isinstance(doc["sections"], list):
        doc["sections"] = []

    coll = MongoDB.get_collection(Collections.DOCUMENT_TEMPLATES)
    r = await coll.insert_one(doc)
    doc["_id"] = r.inserted_id
    return _serialize_doc(doc)


async def update_template(template_id: str, data: dict) -> Optional[Dict[str, Any]]:
    """Update template by _id."""
    if not template_id:
        return None
    try:
        oid = ObjectId(template_id)
    except Exception:
        return None

    update_fields: Dict[str, Any] = {}
    if "name" in data:
        update_fields["name"] = _sanitize_name(data["name"])
    if "type" in data:
        update_fields["type"] = _validate_type(data["type"])
    if "sections" in data:
        sections = data["sections"]
        update_fields["sections"] = sections if isinstance(sections, list) else []

    if not update_fields:
        return await get_template(template_id)

    coll = MongoDB.get_collection(Collections.DOCUMENT_TEMPLATES)
    result = await coll.find_one_and_update(
        {"_id": oid},
        {"$set": update_fields},
        return_document=ReturnDocument.AFTER,
    )
    return _serialize_doc(result) if result else None


async def delete_template(template_id: str) -> bool:
    """Delete template by _id. Returns True if deleted."""
    if not template_id:
        return False
    try:
        oid = ObjectId(template_id)
    except Exception:
        return False
    coll = MongoDB.get_collection(Collections.DOCUMENT_TEMPLATES)
    result = await coll.delete_one({"_id": oid})
    return result.deleted_count > 0


DEFAULT_TEMPLATES = [
    {
        "name": "Standard Technical Bid",
        "type": "technical_bid",
        "sections": [
            "Overview",
            "Technical Specifications",
            "Key Requirements",
            "Compliance Status",
            "Eligibility",
        ],
    },
    {
        "name": "Compliance Checklist",
        "type": "compliance",
        "sections": [
            "Eligibility Notes",
            "Deviations",
            "Certificates Required",
            "Compliance Status",
        ],
    },
    {
        "name": "Financial Proposal",
        "type": "financial",
        "sections": [
            "Bid Value",
            "Price Breakdown",
            "Payment Terms",
            "Validity",
        ],
    },
]


async def seed_default_templates() -> int:
    """Insert 3 default templates if collection is empty. Returns count inserted."""
    coll = MongoDB.get_collection(Collections.DOCUMENT_TEMPLATES)
    count = await coll.count_documents({})
    if count > 0:
        logger.debug("document_templates already has data, skipping seed")
        return 0
    inserted = 0
    for tpl in DEFAULT_TEMPLATES:
        await coll.insert_one(dict(tpl))
        inserted += 1
    logger.info(f"Seeded {inserted} default document templates")
    return inserted
