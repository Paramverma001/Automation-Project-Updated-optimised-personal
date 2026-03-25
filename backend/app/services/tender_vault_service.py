"""User tender application document vault (MongoDB + local files)."""

import logging
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from bson import ObjectId

from app.database import MongoDB, Collections
from app.schemas.tender_vault import TenderVaultCategory
from app.services.storage_service import (
    copy_tender_vault_to_response_attachment,
    get_response_tender_attachment_path,
    get_tender_vault_path,
    store_tender_vault_file,
)

logger = logging.getLogger(__name__)


def _serialize(doc: Dict[str, Any]) -> Dict[str, Any]:
    out = dict(doc)
    if out.get("_id") is not None:
        out["id"] = str(out["_id"])
    out.pop("_id", None)
    for k in ("created_at", "updated_at"):
        if out.get(k) and hasattr(out[k], "isoformat"):
            out[k] = out[k].isoformat()
    return out


async def list_vault_documents(user_id: str, workspace_id: str) -> List[Dict[str, Any]]:
    coll = MongoDB.get_collection(Collections.TENDER_VAULT_DOCUMENTS)
    cursor = (
        coll.find({"user_id": str(user_id), "workspace_id": str(workspace_id)})
        .sort("created_at", -1)
    )
    return [_serialize(d) async for d in cursor]


async def add_vault_document(
    user_id: str,
    workspace_id: str,
    category: str,
    content: bytes,
    original_filename: str,
    notes: str = "",
) -> Dict[str, Any]:
    if category not in {e.value for e in TenderVaultCategory}:
        raise ValueError("Invalid document category")
    file_url, _disk = store_tender_vault_file(user_id, workspace_id, content, original_filename)
    prefix = "/api/v1/tender-vault/files/"
    storage_key = file_url.split(prefix, 1)[-1] if prefix in file_url else ""

    coll = MongoDB.get_collection(Collections.TENDER_VAULT_DOCUMENTS)
    now = datetime.now(timezone.utc)
    doc = {
        "user_id": str(user_id),
        "workspace_id": str(workspace_id),
        "category": category,
        "original_filename": original_filename[:255],
        "file_url": file_url,
        "storage_key": storage_key,
        "notes": (notes or "")[:500],
        "created_at": now,
        "updated_at": now,
    }
    r = await coll.insert_one(doc)
    doc["_id"] = r.inserted_id
    return _serialize(doc)


async def delete_vault_document(doc_id: str, user_id: str, workspace_id: str) -> bool:
    try:
        oid = ObjectId(doc_id)
    except Exception:
        return False
    coll = MongoDB.get_collection(Collections.TENDER_VAULT_DOCUMENTS)
    doc = await coll.find_one({"_id": oid, "user_id": str(user_id), "workspace_id": str(workspace_id)})
    if not doc:
        return False
    sk = doc.get("storage_key")
    if sk:
        p = get_tender_vault_path(sk)
        if p and p.is_file():
            try:
                p.unlink()
            except OSError as e:
                logger.warning("Could not delete vault file %s: %s", p, e)
    await coll.delete_one({"_id": oid})
    return True


async def resolve_vault_download(
    storage_key: str,
    user_id: str,
    workspace_id: str,
) -> Optional[tuple]:
    """Return (Path, filename) if the file belongs to this user/workspace."""
    coll = MongoDB.get_collection(Collections.TENDER_VAULT_DOCUMENTS)
    doc = await coll.find_one(
        {
            "storage_key": storage_key,
            "user_id": str(user_id),
            "workspace_id": str(workspace_id),
        }
    )
    if not doc:
        return None
    path = get_tender_vault_path(storage_key)
    if not path:
        return None
    return path, doc.get("original_filename") or path.name


async def attach_vault_to_response(
    vault_doc_ids: List[str],
    user_id: str,
    workspace_id: str,
    response_mongo_id: str,
) -> List[Dict[str, Any]]:
    coll = MongoDB.get_collection(Collections.TENDER_VAULT_DOCUMENTS)
    out: List[Dict[str, Any]] = []
    for vid in vault_doc_ids:
        vid = (vid or "").strip()
        if not vid:
            continue
        try:
            oid = ObjectId(vid)
        except Exception:
            continue
        doc = await coll.find_one({"_id": oid, "user_id": str(user_id), "workspace_id": str(workspace_id)})
        if not doc:
            continue
        sk = doc.get("storage_key")
        if not sk:
            continue
        copied = copy_tender_vault_to_response_attachment(sk, response_mongo_id)
        if not copied:
            continue
        _path, rel_seg = copied
        out.append({
            "vault_document_id": str(doc["_id"]),
            "category": doc.get("category"),
            "original_filename": doc.get("original_filename"),
            "response_attachment_path": rel_seg,
            "response_attachment_url": f"/api/v1/tender-vault/response-attachments/{rel_seg}",
            "attached_at": datetime.now(timezone.utc).isoformat(),
        })
    return out


async def get_response_attachment_path_for_user(
    rel_seg: str,
    user_id: str,
) -> Optional[tuple]:
    """If rel_seg belongs to a response owned by user, return (Path, download_filename)."""
    parts = [p for p in rel_seg.replace("\\", "/").split("/") if p and p != ".."]
    if len(parts) != 2:
        return None
    folder, fname = parts
    try:
        oid = ObjectId(folder)
    except Exception:
        return None
    coll = MongoDB.get_collection(Collections.RESPONSES)
    doc = await coll.find_one({"_id": oid, "created_by": str(user_id)})
    if not doc:
        return None
    full_rel = f"{folder}/{fname}"
    atts = doc.get("tender_attachments") or []
    meta = next((a for a in atts if a.get("response_attachment_path") == full_rel), None)
    if not meta:
        return None
    path = get_response_tender_attachment_path(full_rel)
    if not path:
        return None
    name = meta.get("original_filename") or fname
    return path, str(name)


async def ensure_tender_vault_indexes() -> None:
    try:
        coll = MongoDB.get_collection(Collections.TENDER_VAULT_DOCUMENTS)
        await coll.create_index([("user_id", 1), ("workspace_id", 1), ("created_at", -1)])
        await coll.create_index([("user_id", 1), ("workspace_id", 1), ("category", 1)])
    except Exception as e:
        logger.debug("tender vault indexes: %s", e)
