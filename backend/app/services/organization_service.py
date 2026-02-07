"""
Organization Service

Business logic for organization management.
"""

import uuid
from typing import List, Optional
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from fastapi import HTTPException, status

from app.models.organization import Organization, OrganizationMember, MemberRole, MemberStatus
from app.schemas.organization import (
    OrganizationCreate,
    OrganizationUpdate,
    OrganizationMemberCreate,
    OrganizationMemberUpdate,
)


class OrganizationService:
    """Service for organization operations."""
    
    def __init__(self, session: AsyncSession):
        self.session = session
    
    async def create_organization(
        self,
        organization_data: OrganizationCreate,
        user_id: uuid.UUID
    ) -> Organization:
        """
        Create a new organization and add creator as owner.
        
        Args:
            organization_data: Organization creation data
            user_id: ID of the user creating the organization
        
        Returns:
            Created organization
        """
        # Create organization
        org = Organization(
            id=str(uuid.uuid4()),
            **organization_data.model_dump()
        )
        self.session.add(org)
        
        # Add creator as owner
        member = OrganizationMember(
            id=str(uuid.uuid4()),
            organization_id=org.id,
            user_id=str(user_id),
            role=MemberRole.OWNER,
            status=MemberStatus.ACTIVE,
        )
        self.session.add(member)
        
        await self.session.commit()
        await self.session.refresh(org)
        
        return org
    
    async def get_organization(self, org_id: uuid.UUID) -> Optional[Organization]:
        """Get organization by ID."""
        result = await self.session.execute(
            select(Organization).where(Organization.id == str(org_id))
        )
        return result.scalar_one_or_none()
    
    async def list_user_organizations(
        self,
        user_id: uuid.UUID,
        skip: int = 0,
        limit: int = 100
    ) -> List[Organization]:
        """List all organizations for a user."""
        result = await self.session.execute(
            select(Organization)
            .join(OrganizationMember)
            .where(
                OrganizationMember.user_id == str(user_id),
                OrganizationMember.status == MemberStatus.ACTIVE
            )
            .offset(skip)
            .limit(limit)
        )
        return list(result.scalars().all())
    
    async def update_organization(
        self,
        org_id: uuid.UUID,
        organization_data: OrganizationUpdate,
    ) -> Organization:
        """Update organization details."""
        org = await self.get_organization(org_id)
        
        if not org:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Organization not found"
            )
        
        # Update fields
        for field, value in organization_data.model_dump(exclude_unset=True).items():
            setattr(org, field, value)
        
        await self.session.commit()
        await self.session.refresh(org)
        
        return org
    
    async def delete_organization(self, org_id: uuid.UUID) -> bool:
        """Delete organization (soft delete by marking inactive)."""
        org = await self.get_organization(org_id)
        
        if not org:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Organization not found"
            )
        
        # Delete organization (CASCADE will handle members)
        await self.session.delete(org)
        await self.session.commit()
        
        return True
    
    async def check_user_permission(
        self,
        user_id: uuid.UUID,
        org_id: uuid.UUID,
        required_roles: List[MemberRole] = None
    ) -> bool:
        """
        Check if user has permission in organization.
        
        Args:
            user_id: User ID
            org_id: Organization ID
            required_roles: List of acceptable roles (None = any active member)
        
        Returns:
            True if user has permission
        """
        result = await self.session.execute(
            select(OrganizationMember).where(
                OrganizationMember.user_id == str(user_id),
                OrganizationMember.organization_id == str(org_id),
                OrganizationMember.status == MemberStatus.ACTIVE,
            )
        )
        member = result.scalar_one_or_none()
        
        if not member:
            return False
        
        if required_roles and member.role not in required_roles:
            return False
        
        return True
