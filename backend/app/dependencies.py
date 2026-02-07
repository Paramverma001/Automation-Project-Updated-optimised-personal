"""
Dependencies Module

FastAPI dependency injection utilities.
"""

from typing import AsyncGenerator
import uuid
from fastapi import Depends
from fastapi_users.db import SQLAlchemyUserDatabase
from sqlalchemy.ext.asyncio import AsyncSession
from app.database import get_async_session
from app.models.user import User


async def get_user_db(
    session: AsyncSession = Depends(get_async_session)
) -> AsyncGenerator[SQLAlchemyUserDatabase, None]:
    """
    Get user database dependency for fastapi-users.
    
    This is required by fastapi-users to interact with the User model.
    """
    yield SQLAlchemyUserDatabase(session, User)
