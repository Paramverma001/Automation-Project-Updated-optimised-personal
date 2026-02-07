"""
Common Schemas

Shared response schemas and utilities.
"""

from typing import Optional, Generic, TypeVar, Any, List
from datetime import datetime
from pydantic import BaseModel, Field


T = TypeVar('T')


class SuccessResponse(BaseModel, Generic[T]):
    """Standard success response format."""
    
    success: bool = True
    data: Optional[T] = None
    message: str = "Operation successful"
    meta: Optional[dict] = None
    
    class Config:
        json_schema_extra = {
            "example": {
                "success": True,
                "data": {},
                "message": "Operation successful",
                "meta": {
                    "timestamp": "2026-02-06T12:00:00Z",
                    "version": "1.0"
                }
            }
        }


class ErrorDetail(BaseModel):
    """Error detail schema."""
    
    field: Optional[str] = None
    message: str


class ErrorResponse(BaseModel):
    """Standard error response format."""
    
    success: bool = False
    data: None = None
    message: str
    errors: List[ErrorDetail] = Field(default_factory=list)
    meta: Optional[dict] = None


class PaginationMeta(BaseModel):
    """Pagination metadata."""
    
    page: int = Field(..., ge=1, description="Current page number")
    page_size: int = Field(..., ge=1, le=100, description="Items per page")
    total_items: int = Field(..., ge=0, description="Total number of items")
    total_pages: int = Field(..., ge=0, description="Total number of pages")


class PaginatedResponse(BaseModel, Generic[T]):
    """Paginated response format."""
    
    success: bool = True
    data: List[T]
    meta: PaginationMeta
    
    class Config:
        from_attributes = True


class MessageResponse(BaseModel):
    """Simple message response."""
    
    message: str
    success: bool = True


# Token response
class Token(BaseModel):
    """OAuth2 token response."""
    
    access_token: str
    token_type: str = "bearer"


class TokenData(BaseModel):
    """Token payload data."""
    
    email: Optional[str] = None
