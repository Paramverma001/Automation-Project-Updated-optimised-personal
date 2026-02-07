"""
Database Configuration and Connections

Handles SQLAlchemy (MySQL) and Motor (MongoDB) database connections.
"""

from typing import AsyncGenerator
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine, async_sessionmaker
from sqlalchemy.orm import DeclarativeBase
from motor.motor_asyncio import AsyncIOMotorClient
from app.config import settings


# ============================================================================
# SQLAlchemy (MySQL) Setup
# ============================================================================

# Create async engine
engine = create_async_engine(
    settings.mysql_url,
    echo=settings.DEBUG,
    pool_pre_ping=True,
    pool_size=10,
    max_overflow=20,
)

# Create session factory
async_session_maker = async_sessionmaker(
    engine,
    class_=AsyncSession,
    expire_on_commit=False,
)


class Base(DeclarativeBase):
    """Base class for SQLAlchemy models."""
    pass


async def get_async_session() -> AsyncGenerator[AsyncSession, None]:
    """
    Dependency for getting async database sessions.
    
    Usage in FastAPI:
        @app.get("/items")
        async def get_items(session: AsyncSession = Depends(get_async_session)):
            ...
    """
    async with async_session_maker() as session:
        yield session


async def init_db():
    """Initialize database - create all tables."""
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)


async def close_db():
    """Close database connections."""
    await engine.dispose()


# ============================================================================
# MongoDB Setup
# ============================================================================

class MongoDB:
    """MongoDB connection manager."""
    
    client: AsyncIOMotorClient = None
    
    @classmethod
    def connect(cls):
        """Connect to MongoDB."""
        cls.client = AsyncIOMotorClient(
            settings.mongodb_url,
            maxPoolSize=10,
            minPoolSize=1,
        )
        print(f"Connected to MongoDB at {settings.MONGODB_HOST}:{settings.MONGODB_PORT}")
    
    @classmethod
    def close(cls):
        """Close MongoDB connection."""
        if cls.client:
            cls.client.close()
            print("Closed MongoDB connection")
    
    @classmethod
    def get_database(cls):
        """Get MongoDB database instance."""
        if not cls.client:
            cls.connect()
        return cls.client[settings.MONGODB_DATABASE]
    
    @classmethod
    def get_collection(cls, collection_name: str):
        """Get a specific collection."""
        db = cls.get_database()
        return db[collection_name]


# Convenience function
def get_mongodb():
    """Get MongoDB database instance (for dependency injection)."""
    return MongoDB.get_database()


# Collection names (constants)
class Collections:
    """MongoDB collection names."""
    RAW_BIDS = "raw_bids"
    BID_DOCUMENTS = "bid_documents"
    GENERATED_DOCUMENTS = "generated_documents"
    DOCUMENT_TEMPLATES = "document_templates"
    AGENT_LOGS = "agent_logs"
