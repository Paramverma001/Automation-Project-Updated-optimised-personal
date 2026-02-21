"""API v1: auth + users + organizations + bids."""

from fastapi import APIRouter

from app.api.v1 import auth, organizations, bids, analytics, documents, reports
from app.schemas.user import UserRead, UserCreate, UserUpdate

api_router = APIRouter(prefix="/v1")

api_router.include_router(
    auth.fastapi_users.get_auth_router(auth.auth_backend),
    prefix="/auth",
    tags=["Authentication"]
)

api_router.include_router(
    auth.fastapi_users.get_register_router(UserRead, UserCreate),
    prefix="/auth",
    tags=["Authentication"]
)

api_router.include_router(
    auth.fastapi_users.get_reset_password_router(),
    prefix="/auth",
    tags=["Authentication"]
)
api_router.include_router(
    auth.fastapi_users.get_verify_router(UserRead),
    prefix="/auth",
    tags=["Authentication"]
)
api_router.include_router(
    auth.fastapi_users.get_users_router(UserRead, UserUpdate),
    prefix="/users",
    tags=["Users"]
)
api_router.include_router(organizations.router)
api_router.include_router(bids.router)
api_router.include_router(analytics.router)
api_router.include_router(documents.router)
api_router.include_router(reports.router)

__all__ = ["api_router"]
