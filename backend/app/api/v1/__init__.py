"""API v1 package."""

from fastapi import APIRouter
from app.api.v1 import auth, organizations

# Create v1 router
api_router = APIRouter(prefix="/v1")

# Include auth routes from fastapi-users
from app.schemas.user import UserRead, UserCreate, UserUpdate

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

# Include organization routes
api_router.include_router(organizations.router)

__all__ = ["api_router"]
