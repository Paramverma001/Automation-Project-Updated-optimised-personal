"""
Organization Schemas

Pydantic schemas for organization data validation and serialization.
"""

from typing import Optional
from datetime import datetime
from decimal import Decimal
from pydantic import BaseModel, ConfigDict, Field, EmailStr
import uuid
from app.models.organization import OrganizationType, MemberRole, MemberStatus


class OrganizationBase(BaseModel):
    """Base organization schema with common fields."""
    
    name: str = Field(..., min_length=1, max_length=255)
    registration_number: Optional[str] = Field(None, max_length=100)
    gstin: Optional[str] = Field(None, min_length=15, max_length=15)
    pan: Optional[str] = Field(None, min_length=10, max_length=10)
    organization_type: OrganizationType
    address: Optional[str] = None
    city: Optional[str] = Field(None, max_length=100)
    state: Optional[str] = Field(None, max_length=100)
    pincode: Optional[str] = Field(None, max_length=10)
    country: str = "India"
    phone: Optional[str] = Field(None, max_length=20)
    email: Optional[EmailStr] = None
    website: Optional[str] = Field(None, max_length=255)
    is_msme: bool = False
    msme_certificate_number: Optional[str] = Field(None, max_length=100)
    is_startup: bool = False
    dpiit_number: Optional[str] = Field(None, max_length=100)
    annual_turnover: Optional[Decimal] = None
    year_of_establishment: Optional[int] = Field(None, ge=1900, le=2100)


class OrganizationCreate(OrganizationBase):
    """Schema for creating a new organization."""
    pass


class OrganizationUpdate(BaseModel):
    """Schema for updating organization data."""
    
    name: Optional[str] = Field(None, min_length=1, max_length=255)
    registration_number: Optional[str] = Field(None, max_length=100)
    gstin: Optional[str] = Field(None, min_length=15, max_length=15)
    pan: Optional[str] = Field(None, min_length=10, max_length=10)
    organization_type: Optional[OrganizationType] = None
    address: Optional[str] = None
    city: Optional[str] = Field(None, max_length=100)
    state: Optional[str] = Field(None, max_length=100)
    pincode: Optional[str] = Field(None, max_length=10)
    country: Optional[str] = None
    phone: Optional[str] = Field(None, max_length=20)
    email: Optional[EmailStr] = None
    website: Optional[str] = Field(None, max_length=255)
    is_msme: Optional[bool] = None
    msme_certificate_number: Optional[str] = Field(None, max_length=100)
    is_startup: Optional[bool] = None
    dpiit_number: Optional[str] = Field(None, max_length=100)
    annual_turnover: Optional[Decimal] = None
    year_of_establishment: Optional[int] = Field(None, ge=1900, le=2100)


class OrganizationRead(OrganizationBase):
    """Schema for reading organization data."""
    
    model_config = ConfigDict(from_attributes=True)

    id: str
    created_at: datetime
    updated_at: datetime


class OrganizationMemberBase(BaseModel):
    """Base organization member schema."""
    
    role: MemberRole = MemberRole.VIEWER
    status: MemberStatus = MemberStatus.ACTIVE


class OrganizationMemberCreate(OrganizationMemberBase):
    """Schema for adding a member to organization."""
    
    user_id: uuid.UUID
    organization_id: uuid.UUID


class OrganizationMemberUpdate(BaseModel):
    """Schema for updating member role/status."""
    
    role: Optional[MemberRole] = None
    status: Optional[MemberStatus] = None


class OrganizationMemberRead(OrganizationMemberBase):
    """Schema for reading member data."""
    
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    organization_id: uuid.UUID
    user_id: uuid.UUID
    invited_by: Optional[uuid.UUID] = None
    created_at: datetime
    updated_at: datetime
