"""Templates API – CRUD for document templates."""

from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field, field_validator

from app.api.v1.auth import current_active_user
from app.models.user import User
from app.schemas.common import MessageResponse, SuccessResponse
from app.services.template_service import (
    list_templates,
    get_template,
    create_template,
    update_template,
    delete_template,
)

router = APIRouter(prefix="/templates", tags=["Templates"])

VALID_TYPES = ["technical_bid", "compliance", "financial"]


class TemplateCreate(BaseModel):
    """Request body for creating a template."""

    name: str = Field(..., min_length=1, max_length=200, description="Template name")
    type: str = Field(..., description="Template type")
    sections: List[str] = Field(default_factory=list, description="Section names")

    @field_validator("type")
    @classmethod
    def validate_type(cls, v: str) -> str:
        t = v.strip().lower()
        if t not in VALID_TYPES:
            raise ValueError(f"type must be one of: {', '.join(VALID_TYPES)}")
        return t


class TemplateUpdate(BaseModel):
    """Request body for updating a template."""

    name: Optional[str] = Field(None, min_length=1, max_length=200)
    type: Optional[str] = None
    sections: Optional[List[str]] = None

    @field_validator("type")
    @classmethod
    def validate_type(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return v
        t = v.strip().lower()
        if t not in VALID_TYPES:
            raise ValueError(f"type must be one of: {', '.join(VALID_TYPES)}")
        return t


@router.get("", response_model=SuccessResponse[List[Dict[str, Any]]])
async def list_templates_endpoint(
    current_user: User = Depends(current_active_user),
):
    """List all document templates. Auth required."""
    templates = await list_templates()
    return SuccessResponse(data=templates, message=f"Found {len(templates)} templates")


@router.get("/{template_id}", response_model=SuccessResponse[Dict[str, Any]])
async def get_template_endpoint(
    template_id: str,
    current_user: User = Depends(current_active_user),
):
    """Get a template by ID. Auth required."""
    template = await get_template(template_id)
    if not template:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Template not found",
        )
    return SuccessResponse(data=template, message="Template retrieved successfully")


@router.post(
    "",
    response_model=SuccessResponse[Dict[str, Any]],
    status_code=status.HTTP_201_CREATED,
)
async def create_template_endpoint(
    body: TemplateCreate,
    current_user: User = Depends(current_active_user),
):
    """Create a new template. Requires authentication."""
    try:
        template = await create_template(body.model_dump())
        return SuccessResponse(data=template, message="Template created successfully")
    except HTTPException:
        raise
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))


@router.put("/{template_id}", response_model=SuccessResponse[Dict[str, Any]])
async def update_template_endpoint(
    template_id: str,
    body: TemplateUpdate,
    current_user: User = Depends(current_active_user),
):
    """Update a template. Requires authentication."""
    data = body.model_dump(exclude_unset=True)
    if not data:
        template = await get_template(template_id)
        if not template:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Template not found",
            )
        return SuccessResponse(data=template, message="No changes applied")
    try:
        template = await update_template(template_id, data)
        if not template:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Template not found",
            )
        return SuccessResponse(data=template, message="Template updated successfully")
    except HTTPException:
        raise
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))


@router.delete("/{template_id}", response_model=MessageResponse)
async def delete_template_endpoint(
    template_id: str,
    current_user: User = Depends(current_active_user),
):
    """Delete a template. Requires authentication."""
    deleted = await delete_template(template_id)
    if not deleted:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Template not found",
        )
    return MessageResponse(message="Template deleted successfully")
