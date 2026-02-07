"""
Organization API Endpoints

CRUD endpoints for organization management.
"""

import uuid
from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_async_session
from app.models.user import User
from app.models.organization import MemberRole
from app.schemas.organization import (
    OrganizationCreate,
    OrganizationUpdate,
    OrganizationRead,
)
from app.schemas.common import SuccessResponse, MessageResponse
from app.services.organization_service import OrganizationService
from app.api.v1.auth import current_active_user


router = APIRouter(prefix="/organizations", tags=["Organizations"])


@router.post(
    "",
    response_model=SuccessResponse[OrganizationRead],
    status_code=status.HTTP_201_CREATED,
    summary="Create Organization",
    description="Create a new organization. The creator becomes the owner."
)
async def create_organization(
    organization_data: OrganizationCreate,
    session: AsyncSession = Depends(get_async_session),
    current_user: User = Depends(current_active_user),
):
    """Create a new organization."""
    service = OrganizationService(session)
    
    org = await service.create_organization(organization_data, current_user.id)
    
    return SuccessResponse(
        data=OrganizationRead.model_validate(org),
        message="Organization created successfully"
    )


@router.get(
    "",
    response_model=SuccessResponse[List[OrganizationRead]],
    summary="List Organizations",
    description="Get all organizations for the current user."
)
async def list_organizations(
    skip: int = 0,
    limit: int = 100,
    session: AsyncSession = Depends(get_async_session),
    current_user: User = Depends(current_active_user),
):
    """List user's organizations."""
    service = OrganizationService(session)
    
    organizations = await service.list_user_organizations(
        current_user.id,
        skip=skip,
        limit=limit
    )
    
    return SuccessResponse(
        data=[OrganizationRead.model_validate(org) for org in organizations],
        message=f"Found {len(organizations)} organizations"
    )


@router.get(
    "/{org_id}",
    response_model=SuccessResponse[OrganizationRead],
    summary="Get Organization",
    description="Get organization details by ID."
)
async def get_organization(
    org_id: uuid.UUID,
    session: AsyncSession = Depends(get_async_session),
    current_user: User = Depends(current_active_user),
):
    """Get organization by ID."""
    service = OrganizationService(session)
    
    # Check permission
    has_permission = await service.check_user_permission(
        current_user.id,
        org_id
    )
    
    if not has_permission:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You don't have access to this organization"
        )
    
    org = await service.get_organization(org_id)
    
    if not org:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Organization not found"
        )
    
    return SuccessResponse(
        data=OrganizationRead.model_validate(org),
        message="Organization retrieved successfully"
    )


@router.patch(
    "/{org_id}",
    response_model=SuccessResponse[OrganizationRead],
    summary="Update Organization",
    description="Update organization details. Requires ADMIN or OWNER role."
)
async def update_organization(
    org_id: uuid.UUID,
    organization_data: OrganizationUpdate,
    session: AsyncSession = Depends(get_async_session),
    current_user: User = Depends(current_active_user),
):
    """Update organization."""
    service = OrganizationService(session)
    
    # Check permission (only ADMIN and OWNER can update)
    has_permission = await service.check_user_permission(
        current_user.id,
        org_id,
        required_roles=[MemberRole.OWNER, MemberRole.ADMIN]
    )
    
    if not has_permission:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You don't have permission to update this organization"
        )
    
    org = await service.update_organization(org_id, organization_data)
    
    return SuccessResponse(
        data=OrganizationRead.model_validate(org),
        message="Organization updated successfully"
    )


@router.delete(
    "/{org_id}",
    response_model=MessageResponse,
    summary="Delete Organization",
    description="Delete organization. Requires OWNER role."
)
async def delete_organization(
    org_id: uuid.UUID,
    session: AsyncSession = Depends(get_async_session),
    current_user: User = Depends(current_active_user),
):
    """Delete organization."""
    service = OrganizationService(session)
    
    # Check permission (only OWNER can delete)
    has_permission = await service.check_user_permission(
        current_user.id,
        org_id,
        required_roles=[MemberRole.OWNER]
    )
    
    if not has_permission:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only organization owners can delete the organization"
        )
    
    await service.delete_organization(org_id)
    
    return MessageResponse(
        message="Organization deleted successfully"
    )
