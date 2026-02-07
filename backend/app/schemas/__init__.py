"""Schemas package."""

from app.schemas.user import (
    UserRead,
    UserCreate,
    UserUpdate,
    UserProfileRead,
    UserProfileUpdate,
)
from app.schemas.organization import (
    OrganizationCreate,
    OrganizationUpdate,
    OrganizationRead,
    OrganizationMemberCreate,
    OrganizationMemberUpdate,
    OrganizationMemberRead,
)
from app.schemas.common import (
    SuccessResponse,
    ErrorResponse,
    ErrorDetail,
    PaginatedResponse,
    PaginationMeta,
    MessageResponse,
    Token,
    TokenData,
)

__all__ = [
    # User
    "UserRead",
    "UserCreate",
    "UserUpdate",
    "UserProfileRead",
    "UserProfileUpdate",
    # Organization
    "OrganizationCreate",
    "OrganizationUpdate",
    "OrganizationRead",
    "OrganizationMemberCreate",
    "OrganizationMemberUpdate",
    "OrganizationMemberRead",
    # Common
    "SuccessResponse",
    "ErrorResponse",
    "ErrorDetail",
    "PaginatedResponse",
    "PaginationMeta",
    "MessageResponse",
    "Token",
    "TokenData",
]
