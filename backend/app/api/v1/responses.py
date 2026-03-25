"""Phase 4: Bid response and vendor quote APIs."""

from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import Response
from pydantic import BaseModel, Field

from app.api.v1.auth import current_active_user
from app.api.deps.organization import get_active_organization_id
from app.models.user import User
from app.services.response_service import (
    create_response,
    list_responses,
    list_responses_for_bid,
    get_response_by_id,
    update_response,
    delete_response,
    get_vendor_quotes,
    add_vendor_quote,
    finalize_pricing,
    check_compliance,
    get_compliance_report,
    generate_technical_bid_doc,
    generate_compliance_excel_for_response,
    record_generated_document,
    get_response_documents,
    set_document_status,
)

router = APIRouter(prefix="/responses", tags=["Responses"])


def _check_org_response(response: Dict[str, Any], organization_id: str) -> None:
    """Raise 403 if the response belongs to a different organization workspace."""
    rid = response.get("organization_id")
    if not rid or str(rid) != str(organization_id):
        raise HTTPException(
            status_code=403,
            detail="This response is not in your active organization workspace.",
        )


class CreateResponseBody(BaseModel):
    status: Optional[str] = "draft"
    notes: Optional[str] = ""


class UpdateResponseBody(BaseModel):
    status: Optional[str] = None
    notes: Optional[str] = None


class VendorQuoteBody(BaseModel):
    vendor_name: str = ""
    amount: Optional[float] = None
    currency: str = "INR"
    validity_days: Optional[int] = None
    notes: Optional[str] = ""


class FinalizePricingBody(BaseModel):
    selected_vendor_index: Optional[int] = None
    selected_vendor_id: Optional[str] = None
    total_amount: Optional[float] = None
    currency: str = "INR"


# ----- List / get -----


@router.get("", response_model=Dict[str, Any])
async def get_responses_list(
    skip: int = 0,
    limit: int = 20,
    status: Optional[str] = None,
    current_user: User = Depends(current_active_user),
    active_org_id: str = Depends(get_active_organization_id),
):
    """List responses for the active organization (optional status filter)."""
    return await list_responses(
        skip=skip,
        limit=limit,
        status=status,
        organization_id=active_org_id,
    )


@router.get("/{response_id}", response_model=Dict[str, Any])
async def get_response(
    response_id: str,
    current_user: User = Depends(current_active_user),
    active_org_id: str = Depends(get_active_organization_id),
):
    """Get single response by ID."""
    r = await get_response_by_id(response_id)
    if not r:
        raise HTTPException(status_code=404, detail="Response not found")
    _check_org_response(r, active_org_id)
    return {"data": r}


# ----- Create (under bids) is in bids router -----


@router.patch("/{response_id}", response_model=Dict[str, Any])
async def patch_response(
    response_id: str,
    body: UpdateResponseBody,
    current_user: User = Depends(current_active_user),
    active_org_id: str = Depends(get_active_organization_id),
):
    """Update response status/notes."""
    existing = await get_response_by_id(response_id)
    if not existing:
        raise HTTPException(status_code=404, detail="Response not found")
    _check_org_response(existing, active_org_id)
    updates = body.model_dump(exclude_unset=True)
    r = await update_response(response_id, updates)
    return {"data": r}


@router.delete("/{response_id}")
async def delete_response_api(
    response_id: str,
    current_user: User = Depends(current_active_user),
    active_org_id: str = Depends(get_active_organization_id),
):
    """Delete response."""
    existing = await get_response_by_id(response_id)
    if not existing:
        raise HTTPException(status_code=404, detail="Response not found")
    _check_org_response(existing, active_org_id)
    await delete_response(response_id)
    return {"success": True, "message": "Response deleted"}


# ----- Vendor quotes -----


@router.get("/{response_id}/vendor-quotes", response_model=Dict[str, Any])
async def get_quotes(
    response_id: str,
    current_user: User = Depends(current_active_user),
    active_org_id: str = Depends(get_active_organization_id),
):
    """Get vendor quotes for response."""
    r = await get_response_by_id(response_id)
    if not r:
        raise HTTPException(status_code=404, detail="Response not found")
    _check_org_response(r, active_org_id)
    quotes = await get_vendor_quotes(response_id)
    return {"data": quotes}


@router.post("/{response_id}/vendor-quotes", response_model=Dict[str, Any])
async def post_vendor_quote(
    response_id: str,
    body: VendorQuoteBody,
    current_user: User = Depends(current_active_user),
    active_org_id: str = Depends(get_active_organization_id),
):
    """Add vendor quote to response."""
    existing = await get_response_by_id(response_id)
    if not existing:
        raise HTTPException(status_code=404, detail="Response not found")
    _check_org_response(existing, active_org_id)
    quote = await add_vendor_quote(response_id, body.model_dump())
    return {"data": quote}


@router.post("/{response_id}/finalize-pricing", response_model=Dict[str, Any])
async def post_finalize_pricing(
    response_id: str,
    body: FinalizePricingBody,
    current_user: User = Depends(current_active_user),
    active_org_id: str = Depends(get_active_organization_id),
):
    """Finalize pricing (selected vendor / total)."""
    existing = await get_response_by_id(response_id)
    if not existing:
        raise HTTPException(status_code=404, detail="Response not found")
    _check_org_response(existing, active_org_id)
    r = await finalize_pricing(response_id, body.model_dump())
    return {"data": r}


# ----- Compliance -----


@router.post("/{response_id}/check-compliance", response_model=Dict[str, Any])
async def post_check_compliance(
    response_id: str,
    current_user: User = Depends(current_active_user),
    active_org_id: str = Depends(get_active_organization_id),
):
    """Run compliance check and store result on response."""
    existing = await get_response_by_id(response_id)
    if not existing:
        raise HTTPException(status_code=404, detail="Response not found")
    _check_org_response(existing, active_org_id)
    result = await check_compliance(response_id)
    if result is None:
        raise HTTPException(status_code=404, detail="Bid not found for this response")
    return {"data": result}


@router.get("/{response_id}/compliance-report", response_model=Dict[str, Any])
async def get_compliance_report_api(
    response_id: str,
    current_user: User = Depends(current_active_user),
    active_org_id: str = Depends(get_active_organization_id),
):
    """Get compliance report for response."""
    existing = await get_response_by_id(response_id)
    if not existing:
        raise HTTPException(status_code=404, detail="Response not found")
    _check_org_response(existing, active_org_id)
    result = await get_compliance_report(response_id)
    if result is None:
        raise HTTPException(status_code=404, detail="Compliance report not available")
    return {"data": result}


# ----- Document generation -----


@router.post("/{response_id}/generate-technical-bid")
async def post_generate_technical_bid(
    response_id: str,
    current_user: User = Depends(current_active_user),
    active_org_id: str = Depends(get_active_organization_id),
):
    """Generate technical bid DOCX; return as download."""
    existing = await get_response_by_id(response_id)
    if not existing:
        raise HTTPException(status_code=404, detail="Response not found")
    _check_org_response(existing, active_org_id)
    content = await generate_technical_bid_doc(response_id)
    if not content:
        raise HTTPException(status_code=404, detail="Bid data not found for this response")
    await record_generated_document(response_id, "technical_bid", f"bid_{response_id[:8]}.docx")
    return Response(
        content=content,
        media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        headers={"Content-Disposition": f'attachment; filename="technical_bid_{response_id[:8]}.docx"'},
    )


@router.post("/{response_id}/generate-financial-bid")
async def post_generate_financial_bid(
    response_id: str,
    current_user: User = Depends(current_active_user),
    active_org_id: str = Depends(get_active_organization_id),
):
    """Generate financial bid (same as technical DOCX for now; can extend with pricing table)."""
    existing = await get_response_by_id(response_id)
    if not existing:
        raise HTTPException(status_code=404, detail="Response not found")
    _check_org_response(existing, active_org_id)
    content = await generate_technical_bid_doc(response_id)
    if not content:
        raise HTTPException(status_code=404, detail="Bid data not found for this response")
    await record_generated_document(response_id, "financial_bid", f"financial_{response_id[:8]}.docx")
    return Response(
        content=content,
        media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        headers={"Content-Disposition": f'attachment; filename="financial_bid_{response_id[:8]}.docx"'},
    )


@router.post("/{response_id}/generate-compliance-excel")
async def post_generate_compliance_excel(
    response_id: str,
    current_user: User = Depends(current_active_user),
    active_org_id: str = Depends(get_active_organization_id),
):
    """Generate compliance Excel; return as download."""
    existing = await get_response_by_id(response_id)
    if not existing:
        raise HTTPException(status_code=404, detail="Response not found")
    _check_org_response(existing, active_org_id)
    content = await generate_compliance_excel_for_response(response_id)
    if not content:
        raise HTTPException(status_code=404, detail="Bid data not found for this response")
    await record_generated_document(response_id, "compliance_excel", f"compliance_{response_id[:8]}.xlsx")
    return Response(
        content=content,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="compliance_{response_id[:8]}.xlsx"'},
    )


@router.get("/{response_id}/documents", response_model=Dict[str, Any])
async def get_documents(
    response_id: str,
    current_user: User = Depends(current_active_user),
    active_org_id: str = Depends(get_active_organization_id),
):
    """List generated documents for response (with status draft/approved)."""
    r = await get_response_by_id(response_id)
    if not r:
        raise HTTPException(status_code=404, detail="Response not found")
    _check_org_response(r, active_org_id)
    docs = await get_response_documents(response_id)
    return {"data": docs}


class DocumentStatusBody(BaseModel):
    status: str = Field(default="approved", pattern="^(draft|approved)$")


@router.patch("/{response_id}/documents/{doc_index}/status", response_model=Dict[str, Any])
async def patch_document_status(
    response_id: str,
    doc_index: int,
    body: DocumentStatusBody,
    current_user: User = Depends(current_active_user),
    active_org_id: str = Depends(get_active_organization_id),
):
    """Set document status to draft or approved (for workflow: edit, approve)."""
    if doc_index < 0:
        raise HTTPException(status_code=400, detail="Invalid document index")
    existing = await get_response_by_id(response_id)
    if not existing:
        raise HTTPException(status_code=404, detail="Response not found")
    _check_org_response(existing, active_org_id)
    ok = await set_document_status(response_id, doc_index, body.status)
    if not ok:
        raise HTTPException(status_code=404, detail="Document not found at given index")
    return {"success": True, "status": body.status}
