"""Settings from environment variables (Pydantic). All values overridable via env; defaults are for local dev only."""

import os
from pathlib import Path
from typing import List
from pydantic import computed_field
from pydantic_settings import BaseSettings, SettingsConfigDict

_BACKEND_DIR = Path(__file__).resolve().parent.parent
_ENV_FILE = _BACKEND_DIR / ".env"


class Settings(BaseSettings):
    """All values from env. Production: set ENVIRONMENT=production, DEBUG=False, API_PUBLIC_URL, CORS_ORIGINS. Secrets (SECRET_KEY, JWT_SECRET_KEY, MYSQL_PASSWORD) must always be set."""
    APP_NAME: str = "GeM Bid Aggregation Platform"
    APP_VERSION: str = "1.0.0"
    DEBUG: bool = False
    ENVIRONMENT: str = "production"
    HOST: str = "0.0.0.0"
    PORT: int = 8000
    MYSQL_HOST: str = "localhost"
    MYSQL_PORT: int = 3306
    MYSQL_USER: str = "root"
    MYSQL_PASSWORD: str  # required
    MYSQL_DATABASE: str = "gem_bids"
    # MongoDB: prefer MONGODB_URI for Atlas/hosted clusters; fall back to host/port/user/password for local dev.
    MONGODB_URI: str = ""
    MONGODB_TLS_ALLOW_INVALID: bool = False  # Set True only for dev if SSL cert verify fails (macOS)
    MONGODB_HOST: str = "localhost"
    MONGODB_PORT: int = 27017
    MONGODB_DATABASE: str = "gem_bids"
    MONGODB_USER: str = ""
    MONGODB_PASSWORD: str = ""
    REDIS_HOST: str = "localhost"
    REDIS_PORT: int = 6379
    REDIS_DB: int = 0
    REDIS_PASSWORD: str = ""
    SECRET_KEY: str  # required
    JWT_SECRET_KEY: str  # required
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    RESET_PASSWORD_TOKEN_EXPIRE_HOURS: int = 24
    CORS_ORIGINS: str = ""  # env: comma-separated (e.g. http://localhost:3000,http://localhost:5173)
    SMTP_HOST: str = "smtp.gmail.com"
    SMTP_PORT: int = 587
    SMTP_USER: str = ""
    SMTP_PASSWORD: str = ""
    SMTP_FROM: str = "noreply@example.com"
    SMTP_TLS: bool = True
    STORAGE_TYPE: str = "local"  # local, s3, minio
    AWS_ACCESS_KEY_ID: str = ""
    AWS_SECRET_ACCESS_KEY: str = ""
    AWS_S3_BUCKET: str = ""
    AWS_REGION: str = ""
    # Optional – use if sir provided these (for IAM/links/docs)
    AWS_S3_BUCKET_ARN: str = ""   # e.g. arn:aws:s3:::bucket-name
    AWS_S3_URI: str = ""          # e.g. s3://bucket-name
    AWS_S3_URL: str = ""          # e.g. https://bucket-name.s3.region.amazonaws.com
    LOG_LEVEL: str = "INFO"
    API_PUBLIC_URL: str = ""  # Optional: e.g. https://api.example.com for emails/links; if empty, derived from HOST:PORT
    FRONTEND_PUBLIC_URL: str = ""  # For email links (reset password, verify). e.g. http://localhost:5173 or https://app.example.com
    OPENAI_API_KEY: str = ""  # For CrewAI agents (Phase 3)
    OPENAI_ORG_ID: str = ""   # Optional: your OpenAI org ID (for billing); from platform.openai.com/org
    QDRANT_HOST: str = "localhost"
    QDRANT_PORT: int = 6333
    GEM_BIDPLUS_URL: str = "https://bidplus.gem.gov.in"
    ALLOWED_EMAIL_DOMAIN: str = ""  # e.g. eximatic.tech - restrict password reset; empty = allow all
    DASHBOARD_CACHE_TTL_SECONDS: int = 60  # Redis cache for GET /analytics/dashboard; 0 disables
    # GeM fetch performance (bid list + PDFs during store_raw_bids)
    GEM_FETCH_DOWNLOAD_PDFS: bool = True  # False = metadata only; fastest fetch (analyze still needs PDF path)
    GEM_FETCH_PDF_CONCURRENCY: int = 5  # Parallel PDF download+enrich per fetch batch (1–12)
    GEM_VECTOR_INDEX_CONCURRENCY: int = 3  # Parallel Qdrant upserts after fetch
    GEM_SCRAPER_COOKIE_WAIT_SEC: float = 2.0  # Sleep after GeM page load before reading cookies (Playwright)
    # Bid PDF: discover/follow linked annexures (URLs in PDF body + link annotations)
    GEM_PDF_MAX_LINKED_DOCS: int = 60  # Max linked files to fetch per bid PDF (1–120)
    GEM_PDF_MAX_LINKED_TEXT_TOTAL: int = 450000  # Max chars merged into linked_document_text for AI/DB
    GEM_PDF_LINK_FETCH_CONCURRENCY: int = 8  # Parallel HTTP fetches while processing one bid PDF
    GEM_PDF_PER_LINK_SNIPPET_CHARS: int = 90000  # Stored text cap per linked file (snippet for UI + agents)
    # Outbound HTTPS (httpx: GeM, PDF download, linked documents). False = skip verify (dev / self-signed chain)
    HTTP_CLIENT_VERIFY_SSL: bool = True
    HTTP_CLIENT_CA_BUNDLE: str = ""  # Optional path to PEM file (corporate CA)

    # --- Marketplace / retail price comparison (optional; bid + analytics pricing tab) ---
    # SerpAPI: Google Shopping aggregates many merchants (Amazon.in, Flipkart, IndiaMART, etc.)
    SERPAPI_API_KEY: str = ""
    SERPAPI_LOCATION: str = "India"
    # Rainforest: Amazon.in search only (supplement if SerpAPI unset or thin Amazon data)
    RAINFOREST_API_KEY: str = ""
    # POST JSON { "query", "gem_price" } → JSON { "sources": [ { "source", "avg_price", "bid_count?", "note?" } ] }
    MARKET_PRICE_WEBHOOK_URL: str = ""
    MARKET_PRICE_WEBHOOK_SECRET: str = ""  # Sent as X-Webhook-Secret when non-empty
    MARKET_PRICE_FETCH_TIMEOUT_SEC: float = 18.0
    # When no bid/reference amount and no live shopping results, use this INR anchor so charts show relative retail estimates (0 = off).
    MARKET_PRICE_ILLUSTRATIVE_INR: float = 100_000.0

    model_config = SettingsConfigDict(
        env_file=str(_ENV_FILE) if _ENV_FILE.exists() else ".env",
        env_file_encoding="utf-8",
        case_sensitive=True,
        extra="ignore"
    )
    
    @computed_field
    @property
    def cors_origins_list(self) -> List[str]:
        """CORS origins as list (from comma-separated CORS_ORIGINS string)."""
        dev_ports = [
            "http://localhost:3000",
            "http://localhost:5173", "http://localhost:5174", "http://localhost:5175",
            "http://localhost:5176", "http://localhost:5177", "http://localhost:5178",
            "http://127.0.0.1:3000",
            "http://127.0.0.1:5173", "http://127.0.0.1:5174", "http://127.0.0.1:5175",
            "http://127.0.0.1:5176", "http://127.0.0.1:5177", "http://127.0.0.1:5178",
        ]
        from_cors = [x.strip() for x in (self.CORS_ORIGINS or "").split(",") if x.strip()]
        if self.DEBUG or self.ENVIRONMENT == "development":
            combined = list(dict.fromkeys(from_cors + dev_ports))
            return combined
        if not from_cors:
            return []
        return from_cors
    
    @property
    def mysql_url(self) -> str:
        """DB URL. In tests (TESTING=1) we use in-memory SQLite."""
        if os.environ.get("TESTING") == "1":
            return "sqlite+aiosqlite:///:memory:"
        return (
            f"mysql+aiomysql://{self.MYSQL_USER}:{self.MYSQL_PASSWORD}"
            f"@{self.MYSQL_HOST}:{self.MYSQL_PORT}/{self.MYSQL_DATABASE}"
        )
    
    @property
    def mysql_url_sync(self) -> str:
        """Sync DB URL for Alembic. SQLite when TESTING=1."""
        if os.environ.get("TESTING") == "1":
            return "sqlite:///:memory:"
        return (
            f"mysql+pymysql://{self.MYSQL_USER}:{self.MYSQL_PASSWORD}"
            f"@{self.MYSQL_HOST}:{self.MYSQL_PORT}/{self.MYSQL_DATABASE}"
        )
    
    @property
    def mongodb_url(self) -> str:
        """MongoDB connection string.

        - In production with MongoDB Atlas or other hosted clusters, set MONGODB_URI
          (e.g. mongodb+srv://user:pass@cluster0.xxxxx.mongodb.net/?retryWrites=true&w=majority)
          and this value will be used as-is.
        - For local dev, leave MONGODB_URI empty and use host/port/user/password/database.
        """
        if self.MONGODB_URI:
            return self.MONGODB_URI

        if self.MONGODB_USER and self.MONGODB_PASSWORD:
            return (
                f"mongodb://{self.MONGODB_USER}:{self.MONGODB_PASSWORD}"
                f"@{self.MONGODB_HOST}:{self.MONGODB_PORT}/{self.MONGODB_DATABASE}"
            )
        return f"mongodb://{self.MONGODB_HOST}:{self.MONGODB_PORT}"
    
    @property
    def redis_url(self) -> str:
        password_part = f":{self.REDIS_PASSWORD}@" if self.REDIS_PASSWORD else ""
        return f"redis://{password_part}{self.REDIS_HOST}:{self.REDIS_PORT}/{self.REDIS_DB}"

    @property
    def api_base_url(self) -> str:
        """Public base URL for the API. Set API_PUBLIC_URL in env for production; else derived from HOST:PORT (no hardcoding)."""
        if self.API_PUBLIC_URL:
            return self.API_PUBLIC_URL.rstrip("/")
        host = "localhost" if self.HOST == "0.0.0.0" else self.HOST
        return f"http://{host}:{self.PORT}"

    @property
    def frontend_base_url(self) -> str:
        """URL for email links (reset password, verify). User clicks link and lands on frontend. Set FRONTEND_PUBLIC_URL in .env."""
        if self.FRONTEND_PUBLIC_URL:
            return self.FRONTEND_PUBLIC_URL.rstrip("/")
        return "http://localhost:5173"


settings = Settings()
