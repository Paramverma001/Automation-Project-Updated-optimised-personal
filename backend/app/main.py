import os
import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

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
        MongoDB.connect()
        logger.info("MongoDB connected")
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

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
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

    return result


@app.exception_handler(404)
async def not_found_handler(request, exc):
    """Return 404 JSON."""
    return JSONResponse(
        status_code=404,
        content={
            "success": False,
            "message": "Resource not found",
            "data": None,
        }
    )


@app.exception_handler(500)
async def internal_error_handler(request, exc):
    """Return 500 JSON with error details in debug mode."""
    import traceback
    error_detail = str(exc)
    if app.debug:
        error_detail = traceback.format_exc()
    
    logger.error(f"500 Error on {request.url.path}: {error_detail}", exc_info=True)
    
    return JSONResponse(
        status_code=500,
        content={
            "success": False,
            "message": "Internal server error",
            "detail": error_detail if app.debug else "Check server logs for details",
            "data": None,
        }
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
