"""MySQL (or SQLite when TESTING=1) + MongoDB connections."""

import os
import logging
from typing import AsyncGenerator
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine, async_sessionmaker
from sqlalchemy.orm import DeclarativeBase
from motor.motor_asyncio import AsyncIOMotorClient
from app.config import settings

logger = logging.getLogger(__name__)

if os.environ.get("TESTING") == "1":
    _engine_kwargs = {"echo": False, "connect_args": {"check_same_thread": False}}
else:
    _engine_kwargs = {
        "echo": settings.DEBUG,
        "pool_pre_ping": True,
        "pool_size": 10,
        "max_overflow": 20,
    }

engine = create_async_engine(settings.mysql_url, **_engine_kwargs)
async_session_maker = async_sessionmaker(
    engine,
    class_=AsyncSession,
    expire_on_commit=False,
)


class Base(DeclarativeBase):
    pass


async def get_async_session() -> AsyncGenerator[AsyncSession, None]:
    """Yields a DB session per request (used via Depends)."""
    async with async_session_maker() as session:
        yield session


async def _ensure_mysql_database():
    """Create MySQL database if it doesn't exist (only for MySQL, not SQLite)."""
    if os.environ.get("TESTING") == "1":
        return
    from app.config import settings
    from sqlalchemy import text
    # Connect without database to create it
    url_no_db = (
        f"mysql+aiomysql://{settings.MYSQL_USER}:{settings.MYSQL_PASSWORD}"
        f"@{settings.MYSQL_HOST}:{settings.MYSQL_PORT}/"
    )
    try:
        from sqlalchemy.ext.asyncio import create_async_engine
        temp_engine = create_async_engine(url_no_db)
        async with temp_engine.begin() as conn:
            await conn.execute(text(f"CREATE DATABASE IF NOT EXISTS `{settings.MYSQL_DATABASE}`"))
        await temp_engine.dispose()
        logger.info(f"Database {settings.MYSQL_DATABASE} ready")
    except Exception as e:
        logger.warning(f"Could not ensure database exists: {e}")


async def init_db():
    """Create database if needed, then create all tables from models."""
    await _ensure_mysql_database()
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)


async def close_db():
    await engine.dispose()


class MongoDB:
    client: AsyncIOMotorClient = None
    _connected = False

    @classmethod
    def connect(cls):
        try:
            # Use certifi for SSL on macOS (fixes CERTIFICATE_VERIFY_FAILED with MongoDB Atlas)
            tls_kw = {}
            if getattr(settings, "MONGODB_TLS_ALLOW_INVALID", False):
                tls_kw["tlsAllowInvalidCertificates"] = True
            elif "mongodb+srv" in settings.mongodb_url or "mongodb.net" in settings.mongodb_url:
                try:
                    import certifi
                    tls_kw["tlsCAFile"] = certifi.where()
                except ImportError:
                    pass
            client = AsyncIOMotorClient(
                settings.mongodb_url,
                maxPoolSize=10,
                minPoolSize=1,
                serverSelectionTimeoutMS=10000,
                **tls_kw,
            )
            client.admin.command("ping")
            cls.client = client
            cls._connected = True
            logger.info("Connected to MongoDB")
        except Exception as e:
            cls.client = None
            cls._connected = False
            logger.warning(f"MongoDB connection failed: {e}. Bids API will not work until MongoDB is available.")
    
    @classmethod
    def close(cls):
        if cls.client:
            cls.client.close()
            logger.info("Closed MongoDB connection")
    
    @classmethod
    def get_database(cls):
        if not cls.client:
            cls.connect()
        if not cls.client:
            raise RuntimeError("MongoDB not connected. Start MongoDB or set MONGODB_URI in .env")
        return cls.client[settings.MONGODB_DATABASE]
    
    @classmethod
    def get_collection(cls, collection_name: str):
        return cls.get_database()[collection_name]


def get_mongodb():
    return MongoDB.get_database()


class Collections:
    """Mongo collection names for Phase 2+."""
    RAW_BIDS = "raw_bids"
    BID_DOCUMENTS = "bid_documents"
    GENERATED_DOCUMENTS = "generated_documents"
    DOCUMENT_TEMPLATES = "document_templates"
    AGENT_LOGS = "agent_logs"
    # Phase 4: bid response workflow + vendor quotes
    RESPONSES = "responses"
    # Phase 7: notifications & alerts
    NOTIFICATIONS = "notifications"
    # Dashboard chart reset snapshots (per user)
    DASHBOARD_CHART_RESETS = "dashboard_chart_resets"
    # User tender application document vault (per workspace)
    TENDER_VAULT_DOCUMENTS = "tender_vault_documents"
