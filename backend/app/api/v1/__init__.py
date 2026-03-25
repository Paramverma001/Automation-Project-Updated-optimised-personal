"""API v1: auth + users + organizations + bids."""

from fastapi import APIRouter

from app.api.v1 import auth, organizations, bids, analytics, documents, reports, responses, notifications, templates, profile, history, search, tender_vault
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
api_router.include_router(profile.router)
api_router.include_router(history.router)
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
api_router.include_router(responses.router)
api_router.include_router(notifications.router)
api_router.include_router(templates.router)
api_router.include_router(search.router)
api_router.include_router(tender_vault.router)

__all__ = ["api_router"]
