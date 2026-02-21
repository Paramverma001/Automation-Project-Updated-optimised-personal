"""
PDF download and text extraction (per doc – Scraper PDF downloader, Analyzer PDF parser).
"""

import io
import logging
from typing import Dict, Optional

import httpx

from app.services.storage_service import store_pdf

logger = logging.getLogger(__name__)


async def download_pdf(url: str, bid_id: str, headers: Optional[Dict[str, str]] = None) -> Optional[str]:
    """
    Download PDF from URL, store in local/S3. Returns stored path/URL or None.
    """
    if not url or not url.strip():
        return None
    try:
        async with httpx.AsyncClient(timeout=30.0, follow_redirects=True) as client:
            resp = await client.get(url, headers=headers or {})
            resp.raise_for_status()
            content = resp.content
            if len(content) < 100:
                return None
            ct = resp.headers.get("content-type", "")
            if "pdf" not in ct.lower() and not content[:4] == b"%PDF":
                return None
            stored = await store_pdf(bid_id, content, f"bid_{bid_id[:20]}.pdf")
            return stored
    except Exception as e:
        logger.warning(f"PDF download failed for {url[:80]}: {e}")
        return None


def extract_text_from_pdf(content: bytes) -> str:
    """Extract text from PDF bytes. Uses pdfplumber."""
    try:
        import pdfplumber
        with pdfplumber.open(io.BytesIO(content)) as pdf:
            text_parts = []
            for page in pdf.pages[:20]:  # max 20 pages
                t = page.extract_text()
                if t:
                    text_parts.append(t)
            return "\n\n".join(text_parts) if text_parts else ""
    except Exception as e:
        logger.warning(f"PDF text extraction failed: {e}")
        return ""


def extract_text_from_pdf_file(path: str) -> str:
    """Extract text from PDF file path."""
    try:
        import pdfplumber
        with pdfplumber.open(path) as pdf:
            text_parts = []
            for page in pdf.pages[:20]:
                t = page.extract_text()
                if t:
                    text_parts.append(t)
            return "\n\n".join(text_parts) if text_parts else ""
    except Exception as e:
        logger.warning(f"PDF text extraction failed: {e}")
        return ""
