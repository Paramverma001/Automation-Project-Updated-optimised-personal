"""
PDF download and text extraction (per doc – Scraper PDF downloader, Analyzer PDF parser).
"""

import io
import logging
import re
from typing import Any, Dict, List, Optional

import httpx

from app.services.storage_service import store_pdf

logger = logging.getLogger(__name__)

# Domains we allow when following links from the bid PDF (e.g. GeM)
ALLOWED_LINK_DOMAINS = ("gem.gov.in", "bidplus.gem.gov.in", "gem.gov")
# Max linked documents to fetch per bid (all clickable links – full automation for vendor)
MAX_LINKED_DOCS_DEFAULT = 30
MAX_LINKED_TEXT_TOTAL = 250000
MAX_PDF_PAGES_FOR_TEXT = 50


def extract_links_from_pdf(content: bytes) -> List[str]:
    """Extract HTTP/HTTPS URLs from PDF link annotations. Uses pypdf."""
    urls: List[str] = []
    try:
        from pypdf import PdfReader
        reader = PdfReader(io.BytesIO(content))
        for page in reader.pages[:50]:
            if "/Annots" not in page:
                continue
            annots = page.get("/Annots")
            if annots is None:
                continue
            for ref in annots:
                try:
                    obj = ref.get_object() if hasattr(ref, "get_object") else ref
                    if not isinstance(obj, dict):
                        continue
                    if obj.get("/Subtype") != "/Link":
                        continue
                    action = obj.get("/A")
                    if action is None:
                        continue
                    if hasattr(action, "get_object"):
                        action = action.get_object()
                    if not isinstance(action, dict):
                        continue
                    uri = action.get("/URI")
                    if uri is None:
                        continue
                    if hasattr(uri, "get_object"):
                        uri = uri.get_object()
                    url = (uri or "").strip() if isinstance(uri, str) else str(uri).strip()
                    if url.startswith("http://") or url.startswith("https://"):
                        url = re.sub(r"^url\s*\(\s*\)", "", url, flags=re.I).strip()
                        if url and url not in urls:
                            urls.append(url)
                except Exception as e:
                    logger.debug("Skip annotation: %s", e)
    except Exception as e:
        logger.warning("PDF link extraction failed: %s", e)
    return urls


async def fetch_linked_document_text(url: str, timeout: float = 15.0) -> str:
    """Fetch a linked document (PDF or HTML) and return extracted text."""
    if not url or not url.strip():
        return ""
    try:
        async with httpx.AsyncClient(timeout=timeout, follow_redirects=True) as client:
            resp = await client.get(url)
            resp.raise_for_status()
            content = resp.content
            ct = (resp.headers.get("content-type") or "").lower()
            if "pdf" in ct or (len(content) > 4 and content[:4] == b"%PDF"):
                return extract_text_from_pdf(content)[:80000]
            try:
                text = content.decode("utf-8", errors="replace")
            except Exception:
                text = content.decode("latin-1", errors="replace")
            text = re.sub(r"<[^>]+>", " ", text)
            text = re.sub(r"\s+", " ", text).strip()
            return text[:50000] if text else ""
    except Exception as e:
        logger.warning("Fetch linked doc %s failed: %s", url[:60], e)
        return ""


def _url_allowed(url: str) -> bool:
    """Allow only known GeM/same-origin domains for linked docs."""
    try:
        from urllib.parse import urlparse
        host = urlparse(url).netloc.lower()
        return any(host == d or host.endswith("." + d) for d in ALLOWED_LINK_DOMAINS)
    except Exception:
        return False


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


async def download_and_enrich_pdf(
    url: str,
    bid_id: str,
    headers: Optional[Dict[str, str]] = None,
    max_linked_docs: int = MAX_LINKED_DOCS_DEFAULT,
) -> Dict[str, Any]:
    """
    Download bid PDF, extract ALL text and ALL clickable links, fetch every linked document.
    So the vendor does not need to read the PDF – AI gets everything (full automation).
    Returns: stored_path, pdf_text, linked_document_urls, linked_documents [{url, text}], linked_document_text.
    """
    result: Dict[str, Any] = {
        "stored_path": None,
        "pdf_text": "",
        "linked_document_urls": [],
        "linked_documents": [],
        "linked_document_text": "",
    }
    if not url or not url.strip():
        return result
    try:
        async with httpx.AsyncClient(timeout=30.0, follow_redirects=True) as client:
            resp = await client.get(url, headers=headers or {})
            resp.raise_for_status()
            content = resp.content
            if len(content) < 100:
                return result
            ct = resp.headers.get("content-type", "")
            if "pdf" not in ct.lower() and content[:4] != b"%PDF":
                return result
            stored = await store_pdf(bid_id, content, f"bid_{bid_id[:20]}.pdf")
            result["stored_path"] = stored
            result["pdf_text"] = extract_text_from_pdf(content)

            links = extract_links_from_pdf(content)
            allowed = [u for u in links if _url_allowed(u)][:max_linked_docs]
            result["linked_document_urls"] = allowed

            if allowed:
                parts = []
                total_chars = 0
                for link in allowed:
                    text = await fetch_linked_document_text(link)
                    snippet = (text[:60000] + "…") if len(text) > 60000 else text
                    result["linked_documents"].append({"url": link, "text": snippet})
                    if text and total_chars < MAX_LINKED_TEXT_TOTAL:
                        take = min(len(text), MAX_LINKED_TEXT_TOTAL - total_chars)
                        parts.append(f"[Link: {link}]\n{text[:take]}")
                        total_chars += take
                    if total_chars >= MAX_LINKED_TEXT_TOTAL:
                        break
                result["linked_document_text"] = "\n\n---\n\n".join(parts)
    except Exception as e:
        logger.warning("download_and_enrich_pdf failed for %s: %s", url[:80], e)
    return result


async def enrich_pdf_content(
    content: bytes,
    max_linked_docs: int = MAX_LINKED_DOCS_DEFAULT,
) -> Dict[str, Any]:
    """
    Extract ALL text and ALL clickable links from PDF bytes, fetch every linked document.
    Use for a local PDF (e.g. GeM-Bidding-9013508.pdf) so AI has everything – vendor need not read.
    Returns: pdf_text, all_links, linked_document_urls, linked_documents [{url, text}], linked_document_text.
    """
    result: Dict[str, Any] = {
        "pdf_text": "",
        "all_links": [],
        "linked_document_urls": [],
        "linked_documents": [],
        "linked_document_text": "",
    }
    if not content or len(content) < 100:
        return result
    try:
        result["pdf_text"] = extract_text_from_pdf(content)
        links = extract_links_from_pdf(content)
        result["all_links"] = links
        allowed = [u for u in links if _url_allowed(u)][:max_linked_docs]
        result["linked_document_urls"] = allowed
        if allowed:
            parts = []
            total_chars = 0
            for link in allowed:
                text = await fetch_linked_document_text(link)
                snippet = (text[:60000] + "…") if len(text) > 60000 else text
                result["linked_documents"].append({"url": link, "text": snippet})
                if text and total_chars < MAX_LINKED_TEXT_TOTAL:
                    take = min(len(text), MAX_LINKED_TEXT_TOTAL - total_chars)
                    parts.append(f"[Link: {link}]\n{text[:take]}")
                    total_chars += take
                if total_chars >= MAX_LINKED_TEXT_TOTAL:
                    break
            result["linked_document_text"] = "\n\n---\n\n".join(parts)
    except Exception as e:
        logger.warning("enrich_pdf_content failed: %s", e)
    return result


def extract_text_from_pdf(content: bytes) -> str:
    """Extract text from PDF bytes (full document for AI). Uses pdfplumber."""
    try:
        import pdfplumber
        with pdfplumber.open(io.BytesIO(content)) as pdf:
            text_parts = []
            for page in pdf.pages[:MAX_PDF_PAGES_FOR_TEXT]:
                t = page.extract_text()
                if t:
                    text_parts.append(t)
            return "\n\n".join(text_parts) if text_parts else ""
    except Exception as e:
        logger.warning(f"PDF text extraction failed: {e}")
        return ""


def extract_text_from_pdf_file(path: str) -> str:
    """Extract text from PDF file path (full document)."""
    try:
        import pdfplumber
        with pdfplumber.open(path) as pdf:
            text_parts = []
            for page in pdf.pages[:MAX_PDF_PAGES_FOR_TEXT]:
                t = page.extract_text()
                if t:
                    text_parts.append(t)
            return "\n\n".join(text_parts) if text_parts else ""
    except Exception as e:
        logger.warning(f"PDF text extraction failed: {e}")
        return ""
