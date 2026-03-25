"""Tender application document vault API — categorized uploads for bid submission."""

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse

from app.api.v1.auth import current_active_user
from app.api.deps.organization import get_active_organization_id
from app.models.user import User
from app.schemas.tender_vault import TenderVaultCategory, tender_application_checklist
from app.services import tender_vault_service as vault_svc

router = APIRouter(prefix="/tender-vault", tags=["Tender documents"])


@router.get("/checklist")
async def get_tender_checklist(
    current_user: User = Depends(current_active_user),
):
    """Indicative document types commonly required for government e-tenders (GeM / CPPP)."""
    return {"categories": [c.model_dump() for c in tender_application_checklist()]}


@router.get("/document-categories")
async def get_document_category_keys(
    current_user: User = Depends(current_active_user),
):
    return {"values": [e.value for e in TenderVaultCategory]}


@router.get("/documents")
async def list_documents(
    current_user: User = Depends(current_active_user),
    workspace_id: str = Depends(get_active_organization_id),
):
    items = await vault_svc.list_vault_documents(str(current_user.id), workspace_id)
    return {"data": items}


@router.post("/documents")
async def upload_document(
    current_user: User = Depends(current_active_user),
    workspace_id: str = Depends(get_active_organization_id),
    category: str = Form(...),
    file: UploadFile = File(...),
    notes: str = Form(""),
):
    if category not in {e.value for e in TenderVaultCategory}:
        raise HTTPException(status_code=400, detail="Invalid category")
    raw = await file.read()
    if not raw:
        raise HTTPException(status_code=400, detail="Empty file")
    try:
        doc = await vault_svc.add_vault_document(
            str(current_user.id),
            workspace_id,
            category,
            raw,
            file.filename or "document",
            notes=notes or "",
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    return {"data": doc}


@router.delete("/documents/{doc_id}")
async def remove_document(
    doc_id: str,
    current_user: User = Depends(current_active_user),
    workspace_id: str = Depends(get_active_organization_id),
):
    ok = await vault_svc.delete_vault_document(doc_id, str(current_user.id), workspace_id)
    if not ok:
        raise HTTPException(status_code=404, detail="Document not found")
    return {"success": True}


@router.get("/files/{file_path:path}")
async def download_vault_file(
    file_path: str,
    current_user: User = Depends(current_active_user),
    workspace_id: str = Depends(get_active_organization_id),
):
    resolved = await vault_svc.resolve_vault_download(file_path, str(current_user.id), workspace_id)
    if not resolved:
        raise HTTPException(status_code=404, detail="File not found")
    path, name = resolved
    return FileResponse(path, filename=name, media_type="application/octet-stream")


@router.get("/response-attachments/{file_path:path}")
async def download_response_attachment(
    file_path: str,
    current_user: User = Depends(current_active_user),
):
    resolved = await vault_svc.get_response_attachment_path_for_user(file_path, str(current_user.id))
    if not resolved:
        raise HTTPException(status_code=404, detail="File not found")
    path, name = resolved
    return FileResponse(path, filename=name, media_type="application/octet-stream")
