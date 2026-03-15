"""
Storage for bid PDFs (local or S3). Validates type and size so we never store executables or overwrite system paths.
"""

import logging
import uuid
from pathlib import Path
from typing import Optional

from app.config import settings

logger = logging.getLogger(__name__)

LOCAL_STORAGE_DIR = Path(__file__).resolve().parent.parent.parent / "storage" / "pdfs"
AVATAR_STORAGE_DIR = Path(__file__).resolve().parent.parent.parent / "storage" / "avatars"
MAX_PDF_SIZE_BYTES = 50 * 1024 * 1024
MAX_AVATAR_SIZE_BYTES = 2 * 1024 * 1024  # 2MB
ALLOWED_AVATAR_TYPES = {"image/jpeg", "image/jpg", "image/png", "image/gif", "image/webp"}
PDF_MAGIC = b"%PDF"


def _ensure_local_dir() -> Path:
    LOCAL_STORAGE_DIR.mkdir(parents=True, exist_ok=True)
    return LOCAL_STORAGE_DIR


def _ensure_avatar_dir() -> Path:
    AVATAR_STORAGE_DIR.mkdir(parents=True, exist_ok=True)
    return AVATAR_STORAGE_DIR


def store_avatar(user_id: str, content: bytes, content_type: str, filename: str = "") -> str:
    """
    Store avatar image. Returns URL path like /api/v1/users/profile/avatar/{safe_name}.
    """
    if len(content) > MAX_AVATAR_SIZE_BYTES:
        raise ValueError(f"Avatar exceeds max size ({MAX_AVATAR_SIZE_BYTES // 1024}KB)")
    if content_type not in ALLOWED_AVATAR_TYPES:
        raise ValueError(f"Invalid type. Allowed: {', '.join(ALLOWED_AVATAR_TYPES)}")
    ext = {  # map content type to extension
        "image/jpeg": ".jpg",
        "image/png": ".png",
        "image/gif": ".gif",
        "image/webp": ".webp",
    }.get(content_type, ".jpg")
    _ensure_avatar_dir()
    safe_user = "".join(c for c in str(user_id) if c.isalnum() or c in "_-")[:36]
    safe_name = f"{safe_user}_{uuid.uuid4().hex[:12]}{ext}"
    path = AVATAR_STORAGE_DIR / safe_name
    path.write_bytes(content)
    return f"/api/v1/users/profile/avatar/{safe_name}"


def get_avatar_path(filename: str) -> Optional[Path]:
    """Return avatar path if valid (prevents path traversal)."""
    safe = "".join(c for c in filename if c.isalnum() or c in "._-")
    if safe != filename:
        return None
    path = (AVATAR_STORAGE_DIR / safe).resolve()
    if not path.is_file():
        return None
    try:
        path.relative_to(AVATAR_STORAGE_DIR.resolve())
    except ValueError:
        return None
    return path


async def store_pdf(bid_id: str, content: bytes, filename: str = "") -> str:
    """
    Store PDF content. Rejects non-PDF or oversized payloads. Returns URL or path.
    """
    if len(content) > MAX_PDF_SIZE_BYTES:
        raise ValueError(f"PDF exceeds max size ({MAX_PDF_SIZE_BYTES // (1024*1024)}MB)")
    if not content.startswith(PDF_MAGIC):
        raise ValueError("Content is not a PDF (missing %PDF header)")
    if settings.STORAGE_TYPE == "s3" and settings.AWS_ACCESS_KEY_ID and settings.AWS_S3_BUCKET:
        return await _store_s3(bid_id, content, filename)
    return _store_local(bid_id, content, filename)


def _store_local(bid_id: str, content: bytes, filename: str) -> str:
    """Store PDF locally. Returns relative path for API serving."""
    _ensure_local_dir()
    ext = ".pdf" if not filename.lower().endswith(".pdf") else ""
    name = filename or f"{bid_id}_{uuid.uuid4().hex[:8]}{ext}"
    safe_name = "".join(c for c in name if c.isalnum() or c in "._-")
    path = LOCAL_STORAGE_DIR / safe_name
    path.write_bytes(content)
    return f"/api/v1/documents/pdf/{safe_name}"


async def _store_s3(bid_id: str, content: bytes, filename: str) -> str:
    """Store PDF in S3. Returns S3 URL or presigned URL."""
    try:
        import boto3
        from botocore.exceptions import ClientError

        s3 = boto3.client(
            "s3",
            aws_access_key_id=settings.AWS_ACCESS_KEY_ID,
            aws_secret_access_key=settings.AWS_SECRET_ACCESS_KEY,
            region_name=settings.AWS_REGION or "ap-south-1",
        )
        key = f"pdfs/{bid_id}/{filename or uuid.uuid4().hex + '.pdf'}"
        s3.put_object(Bucket=settings.AWS_S3_BUCKET, Key=key, Body=content, ContentType="application/pdf")
        url = f"https://{settings.AWS_S3_BUCKET}.s3.{settings.AWS_REGION or 'ap-south-1'}.amazonaws.com/{key}"
        return url
    except Exception as e:
        logger.warning(f"S3 upload failed: {e}, falling back to local")
        return _store_local(bid_id, content, filename)


def get_local_pdf_path(filename: str) -> Optional[Path]:
    """Return path only if it lies inside LOCAL_STORAGE_DIR to prevent path traversal."""
    safe = "".join(c for c in filename if c.isalnum() or c in "._-")
    if safe != filename:
        return None
    path = (LOCAL_STORAGE_DIR / safe).resolve()
    if not path.is_file():
        return None
    try:
        path.relative_to(LOCAL_STORAGE_DIR.resolve())
    except ValueError:
        return None
    return path


def get_s3_presigned_url(s3_url: str, expires_in: int = 3600) -> Optional[str]:
    """Generate presigned URL for private S3 object. Returns None if not S3 or fails."""
    if not s3_url or not s3_url.startswith("https://"):
        return None
    try:
        import re
        import boto3
        # Parse https://bucket.s3.region.amazonaws.com/key
        m = re.match(r"https://([^.]+)\.s3\.([^.]+)\.amazonaws\.com/(.+)", s3_url)
        if not m:
            return None
        bucket, region, key = m.group(1), m.group(2), m.group(3)
        s3 = boto3.client(
            "s3",
            aws_access_key_id=settings.AWS_ACCESS_KEY_ID,
            aws_secret_access_key=settings.AWS_SECRET_ACCESS_KEY,
            region_name=region,
        )
        return s3.generate_presigned_url(
            "get_object", Params={"Bucket": bucket, "Key": key}, ExpiresIn=expires_in
        )
    except Exception as e:
        logger.warning(f"Presigned URL failed: {e}")
        return None
