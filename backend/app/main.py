import os
import logging
from pathlib import Path

# Load .env before any app imports so OPENAI_API_KEY etc. are available
try:
    from dotenv import load_dotenv
    _env_path = Path(__file__).resolve().parent.parent / ".env"
    load_dotenv(_env_path)
except Exception:
    pass

import uuid
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.requests import Request

from app.config import settings
from app.database import init_db, close_db, MongoDB
from app.api.v1 import api_router

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Startup: init DB (and MongoDB unless TESTING). Shutdown: close connections."""
    if os.environ.get("TESTING") != "1":
        logger.info("Starting GeM Bid Aggregation Platform...")

    await init_db()
    if os.environ.get("TESTING") != "1":
        logger.info("MySQL database initialized")
        try:
            from sqlalchemy import text
            from app.database import async_session_maker
            async with async_session_maker() as session:
                await session.execute(text(
                    "ALTER TABLE user_profiles ADD COLUMN last_edited_at DATETIME NULL"
                ))
                await session.commit()
        except Exception as e:
            err = str(e).lower()
            if "duplicate column" in err or "already exists" in err:
                pass
            else:
                logger.warning("Profile migration (last_edited_at): %s", e)
        MongoDB.connect()
        logger.info("MongoDB connected")
        try:
            from app.services.bid_service import ensure_raw_bids_indexes
            await ensure_raw_bids_indexes()
        except Exception as e:
            logger.debug("Bid list indexes skipped: %s", e)
        try:
            from app.services.tender_vault_service import ensure_tender_vault_indexes
            await ensure_tender_vault_indexes()
        except Exception as e:
            logger.debug("Tender vault indexes skipped: %s", e)
        try:
            from app.services.template_service import seed_default_templates
            await seed_default_templates()
        except Exception as e:
            logger.debug("Template seed skipped: %s", e)
        try:
            from app.services.vector_service import ensure_collection
            ensure_collection()
        except Exception as e:
            logger.debug("Qdrant init skipped: %s", e)
        logger.info(f"Server ready at http://{settings.HOST}:{settings.PORT}")
        logger.info(f"API Documentation: http://{settings.HOST}:{settings.PORT}/docs")
        logger.info(f"ReDoc: http://{settings.HOST}:{settings.PORT}/redoc")
        if settings.OPENAI_API_KEY:
            logger.info("OpenAI API key loaded (AI analysis enabled)")
        else:
            logger.warning("OPENAI_API_KEY not set - AI analysis will be disabled")

    yield

    if os.environ.get("TESTING") != "1":
        logger.info("Shutting down...")
    await close_db()
    if os.environ.get("TESTING") != "1":
        MongoDB.close()
        logger.info("Cleanup complete")


app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    description="""
    **GeM Bid Aggregation Platform** - tender discovery and management system.
    
    ## Features
    
    * Authentication - JWT-based authentication with fastapi-users
    * Organizations - Multi-organization support with RBAC
    * Bid Management - Automated bid discovery and analysis (Phase 2)
    * AI Agents - intelligent bid processing (Phase 2)
    * Document Generation - Automated bid document creation (Phase 2)
    
    ## Phase 1 Endpoints
    
    * Authentication (register, login, password reset)
    * User management
    * Organization CRUD
    * API Documentation
    """,
    docs_url="/docs",
    redoc_url="/redoc",
    openapi_url="/openapi.json",
    lifespan=lifespan,
    debug=settings.DEBUG,
)


@app.middleware("http")
async def request_id_middleware(request: Request, call_next):
    """Propagate X-Request-ID for tracing (client may send; else assign UUID)."""
    rid = (request.headers.get("X-Request-ID") or "").strip() or str(uuid.uuid4())
    request.state.request_id = rid
    response = await call_next(request)
    response.headers["X-Request-ID"] = rid
    return response


_cors_origins = settings.cors_origins_list
if not _cors_origins:
    _cors_origins = [
        "http://localhost:5173", "http://localhost:5174", "http://localhost:5175",
        "http://127.0.0.1:5173", "http://127.0.0.1:5174", "http://127.0.0.1:5175",
    ]
    if not settings.DEBUG and settings.ENVIRONMENT == "production":
        logger.warning(
            "CORS_ORIGINS is empty in production. Set CORS_ORIGINS in .env to your frontend URL (e.g. https://app.example.com) or API requests will be blocked."
        )


def _cors_allow_origin(origin: str) -> str | None:
    """Return origin if allowed, else None."""
    if not origin:
        return None
    o = origin.strip().rstrip("/")
    for allowed in _cors_origins:
        if allowed.rstrip("/") == o:
            return origin
    return None


async def _ensure_cors_on_response(request, call_next):
    """Ensure CORS headers on every response (including 500)."""
    response = await call_next(request)
    origin = request.headers.get("origin")
    allowed = _cors_allow_origin(origin) if origin else None
    if allowed and "Access-Control-Allow-Origin" not in response.headers:
        response.headers["Access-Control-Allow-Origin"] = allowed
        response.headers["Access-Control-Allow-Credentials"] = "true"
        response.headers["Access-Control-Expose-Headers"] = "*"
    return response


from starlette.middleware.base import BaseHTTPMiddleware
app.add_middleware(BaseHTTPMiddleware, dispatch=_ensure_cors_on_response)
app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["*"],
)


app.include_router(api_router, prefix="/api")


@app.get("/", tags=["Root"])
async def root():
    """API info and links to docs."""
    return {
        "message": "GeM Bid Aggregation Platform API",
        "version": settings.APP_VERSION,
        "environment": settings.ENVIRONMENT,
        "docs": "/docs",
        "redoc": "/redoc",
    }


@app.get("/health", tags=["Health"])
async def health_check():
    """Liveness check."""
    return {
        "status": "healthy",
        "version": settings.APP_VERSION,
        "environment": settings.ENVIRONMENT,
    }


@app.get("/health/detailed", tags=["Health"])
async def health_detailed():
    """Check MySQL, MongoDB, S3 (optional). Use to verify your setup."""
    result = {"status": "ok", "version": settings.APP_VERSION, "services": {}}

    # MySQL
    try:
        from sqlalchemy import text
        from app.database import async_session_maker
        async with async_session_maker() as session:
            await session.execute(text("SELECT 1"))
        result["services"]["mysql"] = "connected"
    except Exception as e:
        result["services"]["mysql"] = f"error: {str(e)[:80]}"

    # MongoDB
    try:
        if MongoDB.client:
            MongoDB.client.admin.command("ping")
            result["services"]["mongodb"] = "connected"
        else:
            MongoDB.connect()
            if MongoDB.client:
                result["services"]["mongodb"] = "connected"
            else:
                result["services"]["mongodb"] = "not connected"
    except Exception as e:
        result["services"]["mongodb"] = f"error: {str(e)[:80]}"

    # S3 (optional)
    if settings.STORAGE_TYPE == "s3" and settings.AWS_ACCESS_KEY_ID and settings.AWS_S3_BUCKET:
        try:
            import boto3
            s3 = boto3.client(
                "s3",
                aws_access_key_id=settings.AWS_ACCESS_KEY_ID,
                aws_secret_access_key=settings.AWS_SECRET_ACCESS_KEY,
                region_name=settings.AWS_REGION or "ap-south-1",
            )
            s3.head_bucket(Bucket=settings.AWS_S3_BUCKET)
            result["services"]["s3"] = "connected"
        except Exception as e:
            result["services"]["s3"] = f"error: {str(e)[:80]}"
    else:
        result["services"]["s3"] = "not configured (using local storage)"

    # OpenAI (for AI analysis)
    result["services"]["openai"] = "configured" if settings.OPENAI_API_KEY else "not configured (set OPENAI_API_KEY in .env)"

    return result


@app.exception_handler(404)
async def not_found_handler(request: Request, exc):
    """Return 404 JSON."""
    rid = getattr(request.state, "request_id", None)
    payload = {
        "success": False,
        "message": "Resource not found",
        "data": None,
    }
    if rid:
        payload["request_id"] = rid
    return JSONResponse(status_code=404, content=payload, headers={"X-Request-ID": rid} if rid else {})


@app.exception_handler(Exception)
async def internal_error_handler(request: Request, exc):
    """Return 500 JSON for unhandled exceptions. Let HTTPException pass through."""
    from starlette.exceptions import HTTPException as StarletteHTTPException
    if isinstance(exc, StarletteHTTPException):
        raise exc
    import traceback
    error_detail = str(exc)
    if getattr(app, "debug", False):
        error_detail = traceback.format_exc()
    rid = getattr(request.state, "request_id", None)
    logger.error("Error on %s request_id=%s: %s", request.url.path, rid, error_detail, exc_info=True)
    payload = {
        "success": False,
        "message": "Internal server error",
        "detail": error_detail if getattr(app, "debug", False) else "Check server logs",
        "data": None,
    }
    if rid:
        payload["request_id"] = rid
    return JSONResponse(
        status_code=500,
        content=payload,
        headers={"X-Request-ID": rid} if rid else {},
    )


if __name__ == "__main__":
    import uvicorn
    
    uvicorn.run(
        "app.main:app",
        host=settings.HOST,
        port=settings.PORT,
        reload=settings.DEBUG,
        log_level=settings.LOG_LEVEL.lower(),
    )
