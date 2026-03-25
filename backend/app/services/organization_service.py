"""Organization create/list/get/update/delete; creator becomes OWNER."""

import uuid
import logging
from typing import List, Optional
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from fastapi import HTTPException, status

from app.models.organization import Organization, OrganizationMember, MemberRole, MemberStatus
from app.schemas.organization import OrganizationCreate, OrganizationUpdate

logger = logging.getLogger(__name__)


class OrganizationService:
    def __init__(self, session: AsyncSession):
        self.session = session

    async def create_organization(self, organization_data: OrganizationCreate, user_id: uuid.UUID) -> Organization:
        org = Organization(
            id=str(uuid.uuid4()),
            **organization_data.model_dump()
        )
        self.session.add(org)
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

    async def get_organization(self, org_id: str) -> Optional[Organization]:
        result = await self.session.execute(
            select(Organization).where(Organization.id == org_id)
        )
        return result.scalar_one_or_none()

    async def list_user_organizations(
        self,
        user_id: uuid.UUID,
        skip: int = 0,
        limit: int = 100
    ) -> List[Organization]:
        """List all organizations for a user."""
        try:
            result = await self.session.execute(
                select(Organization)
                .join(OrganizationMember, Organization.id == OrganizationMember.organization_id)
                .where(
                    OrganizationMember.user_id == str(user_id),
                    OrganizationMember.status == MemberStatus.ACTIVE
                )
                .offset(skip)
                .limit(limit)
            )
            orgs = list(result.scalars().all())
            return orgs if orgs else []
        except Exception as e:
            logger.error(f"Error in list_user_organizations for user {user_id}: {e}", exc_info=True)
            return []

    async def update_organization(self, org_id: str, organization_data: OrganizationUpdate) -> Organization:
        org = await self.get_organization(org_id)
        
        if not org:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
            detail="Organization not found"
        )
        for field, value in organization_data.model_dump(exclude_unset=True).items():
            setattr(org, field, value)
        
        await self.session.commit()
        await self.session.refresh(org)
        
        return org

    async def delete_organization(self, org_id: str) -> bool:
        org = await self.get_organization(org_id)
        
        if not org:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
            detail="Organization not found"
        )
        await self.session.delete(org)
        await self.session.commit()
        
        return True

    async def list_all_organization_ids(self) -> List[str]:
        """All organization primary keys (for tagging scheduled crawls to every tenant)."""
        result = await self.session.execute(select(Organization.id))
        return [str(row[0]) for row in result.all()]

    async def check_user_permission(
        self, user_id: uuid.UUID, org_id: str, required_roles: List[MemberRole] = None
    ) -> bool:
        """True if user is active member and (if required_roles set) has one of those roles."""
        result = await self.session.execute(
            select(OrganizationMember).where(
                OrganizationMember.user_id == str(user_id),
                OrganizationMember.organization_id == org_id,
                OrganizationMember.status == MemberStatus.ACTIVE,
            )
        )
        member = result.scalar_one_or_none()
        
        if not member:
            return False
        
        if required_roles and member.role not in required_roles:
            return False
        
        return True
