"""Document serving – PDF, DOCX (per doc)."""

from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse

from app.api.v1.auth import current_active_user
from app.models.user import User
from app.services.storage_service import get_local_pdf_path

router = APIRouter(prefix="/documents", tags=["Documents"])


@router.get("/pdf/{filename}")
async def serve_pdf(
    filename: str,
    current_user: User = Depends(current_active_user),
):
    """Serve locally stored PDF. Filename must be safe (alphanumeric, ._-)."""
    safe = "".join(c for c in filename if c.isalnum() or c in "._-")
    if safe != filename:
        raise HTTPException(status_code=400, detail="Invalid filename")
    path = get_local_pdf_path(safe)
    if not path:
        raise HTTPException(status_code=404, detail="PDF not found")
    size = path.stat().st_size
    if size < 100:
        raise HTTPException(
            status_code=404,
            detail="PDF file is empty or corrupted. GeM document may not have been downloaded correctly.",
        )
    return FileResponse(path, media_type="application/pdf", filename=safe)
