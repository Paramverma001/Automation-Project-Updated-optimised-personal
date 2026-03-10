from datetime import datetime, timezone
from typing import Optional
from decimal import Decimal
from sqlalchemy import String, Boolean, DateTime, Numeric, Integer, Enum as SQLEnum, Text
from sqlalchemy.orm import Mapped, mapped_column
import enum
from app.database import Base


class OrganizationType(str, enum.Enum):
    """Organization type enumeration."""
    PRIVATE = "PRIVATE"
    PUBLIC = "PUBLIC"
    PARTNERSHIP = "PARTNERSHIP"
    PROPRIETORSHIP = "PROPRIETORSHIP"
    MSE = "MSE"
    STARTUP = "STARTUP"


class MemberRole(str, enum.Enum):
    """Organization member role enumeration."""
    OWNER = "OWNER"
    ADMIN = "ADMIN"
    BID_MANAGER = "BID_MANAGER"
    ANALYST = "ANALYST"
    VIEWER = "VIEWER"


class MemberStatus(str, enum.Enum):
    """Organization member status enumeration."""
    INVITED = "INVITED"
    ACTIVE = "ACTIVE"
    SUSPENDED = "SUSPENDED"
    REMOVED = "REMOVED"


class Organization(Base):
    """Organization model."""
    
    __tablename__ = "organizations"
    
    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    name: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    registration_number: Mapped[Optional[str]] = mapped_column(String(100))
    gstin: Mapped[Optional[str]] = mapped_column(String(15), index=True)
    pan: Mapped[Optional[str]] = mapped_column(String(10), index=True)
    organization_type: Mapped[OrganizationType] = mapped_column(
        SQLEnum(OrganizationType),
        nullable=False
    )
    
    # Address
    address: Mapped[Optional[str]] = mapped_column(Text)
    city: Mapped[Optional[str]] = mapped_column(String(100))
    state: Mapped[Optional[str]] = mapped_column(String(100))
    pincode: Mapped[Optional[str]] = mapped_column(String(10))
    country: Mapped[str] = mapped_column(String(100), default="India")
    
    # Contact
    phone: Mapped[Optional[str]] = mapped_column(String(20))
    email: Mapped[Optional[str]] = mapped_column(String(255))
    website: Mapped[Optional[str]] = mapped_column(String(255))
    
    # MSME/Startup
    is_msme: Mapped[bool] = mapped_column(Boolean, default=False)
    msme_certificate_number: Mapped[Optional[str]] = mapped_column(String(100))
    is_startup: Mapped[bool] = mapped_column(Boolean, default=False)
    dpiit_number: Mapped[Optional[str]] = mapped_column(String(100))
    
    # Financial
    annual_turnover: Mapped[Optional[Decimal]] = mapped_column(Numeric(15, 2))
    year_of_establishment: Mapped[Optional[int]] = mapped_column(Integer)
    
    # Timestamps
    created_at: Mapped[datetime] = mapped_column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc)
    )
    
    def __repr__(self) -> str:
        return f"<Organization {self.name}>"


class OrganizationMember(Base):
    """Organization member (user-organization relationship with RBAC)."""
    
    __tablename__ = "organization_members"
    
    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    organization_id: Mapped[str] = mapped_column(
        String(36),
        nullable=False,
        index=True
    )
    user_id: Mapped[str] = mapped_column(
        String(36),
        nullable=False,
        index=True
    )
    role: Mapped[MemberRole] = mapped_column(
        SQLEnum(MemberRole),
        default=MemberRole.VIEWER,
        index=True
    )
    status: Mapped[MemberStatus] = mapped_column(
        SQLEnum(MemberStatus),
        default=MemberStatus.ACTIVE,
        index=True
    )
    invited_by: Mapped[Optional[str]] = mapped_column(String(36))
    
    created_at: Mapped[datetime] = mapped_column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc)
    )
    
    def __repr__(self) -> str:
        return f"<Member org={self.organization_id} user={self.user_id} role={self.role}>"
