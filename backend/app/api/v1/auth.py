"""Auth: JWT, register, login, reset password, verify (fastapi-users)."""

import uuid
import logging
from typing import Optional

from fastapi import Depends, Request, HTTPException
from fastapi_users import BaseUserManager, FastAPIUsers, UUIDIDMixin
from fastapi_users.authentication import (
    AuthenticationBackend,
    BearerTransport,
    JWTStrategy,
)
from fastapi_users.db import SQLAlchemyUserDatabase
from fastapi_users.password import PasswordHelper

from app.config import settings
from app.dependencies import get_user_db
from app.models.user import User
from app.utils.security import pwd_context
from app.utils.email import send_welcome_email, send_password_reset_email, send_verification_email

logger = logging.getLogger(__name__)


class UserManager(UUIDIDMixin, BaseUserManager[User, uuid.UUID]):
    reset_password_token_secret = settings.SECRET_KEY
    verification_token_secret = settings.SECRET_KEY

    def __init__(self, user_db: SQLAlchemyUserDatabase):
        super().__init__(user_db, password_helper=PasswordHelper(pwd_context))

    async def on_after_register(self, user: User, request: Optional[Request] = None):
        logger.info(f"User {user.id} ({user.email}) has registered.")
        try:
            sent = await send_welcome_email(user.email, user.email.split("@")[0])
            if not sent:
                logger.warning(
                    "Welcome email was NOT sent to %s. Check: (1) SMTP_USER and SMTP_PASSWORD in .env, "
                    "(2) AWS SES allows the recipient (e.g. verify address in SES or use @eximatic.tech)",
                    user.email,
                )
            else:
                logger.info("Welcome email sent successfully to %s", user.email)
        except Exception as e:
            logger.error(f"Failed to send welcome email to {user.email}: {e}", exc_info=True)

    async def on_after_forgot_password(self, user: User, token: str, request: Optional[Request] = None):
        logger.info(f"User {user.id} requested password reset.")
        try:
            sent = await send_password_reset_email(user.email, token, user.email.split("@")[0])
            if not sent:
                logger.error(f"Password reset email was not sent to {user.email} (SMTP failed or recipient not allowed)")
                domain_hint = f" Use an @{settings.ALLOWED_EMAIL_DOMAIN} email address." if settings.ALLOWED_EMAIL_DOMAIN else ""
                raise HTTPException(
                    status_code=503,
                    detail=f"Password reset email could not be sent.{domain_hint} Ensure SMTP is configured.",
                )
        except HTTPException:
            raise
        except Exception as e:
            logger.error(f"Failed to send password reset email to {user.email}: {e}", exc_info=True)
            domain_hint = f" Use an @{settings.ALLOWED_EMAIL_DOMAIN} email." if settings.ALLOWED_EMAIL_DOMAIN else ""
            raise HTTPException(
                status_code=503,
                detail=f"Password reset email could not be sent. Please try again.{domain_hint}",
            )

    async def on_after_request_verify(self, user: User, token: str, request: Optional[Request] = None):
        logger.info(f"Verification requested for user {user.id}.")
        # Send verification email
        try:
            await send_verification_email(user.email, token, user.email.split("@")[0])
        except Exception as e:
            logger.error(f"Failed to send verification email to {user.email}: {e}", exc_info=True)


async def get_user_manager(user_db: SQLAlchemyUserDatabase = Depends(get_user_db)):
    yield UserManager(user_db)


bearer_transport = BearerTransport(tokenUrl="/api/v1/auth/jwt/login")


def get_jwt_strategy() -> JWTStrategy:
    return JWTStrategy(
        secret=settings.JWT_SECRET_KEY,
        lifetime_seconds=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        algorithm=settings.JWT_ALGORITHM,
    )


auth_backend = AuthenticationBackend(
    name="jwt",
    transport=bearer_transport,
    get_strategy=get_jwt_strategy,
)
fastapi_users = FastAPIUsers[User, uuid.UUID](get_user_manager, [auth_backend])

current_active_user = fastapi_users.current_user(active=True)
current_superuser = fastapi_users.current_user(active=True, superuser=True)
