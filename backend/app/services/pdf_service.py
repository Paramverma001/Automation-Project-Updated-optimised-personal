"""
PDF download and text extraction (per doc – Scraper PDF downloader, Analyzer PDF parser).
"""

import asyncio
import io
import logging
import re
from typing import Any, Dict, List, Optional, Tuple
from urllib.parse import unquote, urlparse

import httpx

from app.config import settings
from app.services.http_client import httpx_client_kwargs
from app.services.storage_service import store_pdf

logger = logging.getLogger(__name__)

# Domains we allow when following links from the bid PDF (GeM + common linked procurement portals)
ALLOWED_LINK_DOMAINS = (
    "gem.gov.in",
    "bidplus.gem.gov.in",
    "gem.gov",
    "eprocure.gov.in",
    "eprocuregpb.nic.in",
    "cppp.gov.in",
)
# Legacy defaults if settings unavailable in tests
MAX_LINKED_DOCS_DEFAULT = 60
MAX_LINKED_TEXT_TOTAL = 450000
MAX_PDF_PAGES_FOR_TEXT = 50

_HTTP_URL_IN_TEXT_RE = re.compile(r"https?://[^\s<>'\"()\[\]{}]+", re.I)


def _pdf_enrich_limits() -> Tuple[int, int, int, int]:
    """(max_linked_docs, max_linked_text_total, link_concurrency, per_link_snippet)."""
    docs = max(1, min(int(getattr(settings, "GEM_PDF_MAX_LINKED_DOCS", MAX_LINKED_DOCS_DEFAULT)), 120))
    total = max(50_000, min(int(getattr(settings, "GEM_PDF_MAX_LINKED_TEXT_TOTAL", MAX_LINKED_TEXT_TOTAL)), 1_000_000))
    conc = max(1, min(int(getattr(settings, "GEM_PDF_LINK_FETCH_CONCURRENCY", 8)), 24))
    snippet = max(8_000, min(int(getattr(settings, "GEM_PDF_PER_LINK_SNIPPET_CHARS", 90_000)), 250_000))
    return docs, total, conc, snippet


def _strip_url_trailing_junk(url: str) -> str:
    return url.rstrip(".,;:'\")]}\u201d\u2019>]")


def extract_http_urls_from_pdf_text(text: str, max_scan_chars: int = 600_000, cap: int = 400) -> List[str]:
    """Find http(s) URLs embedded as plain text in the PDF (not only link annotations)."""
    if not text:
        return []
    chunk = text[:max_scan_chars]
    seen: set = set()
    out: List[str] = []
    for m in _HTTP_URL_IN_TEXT_RE.finditer(chunk):
        u = _strip_url_trailing_junk(m.group(0).strip())
        if not u or u in seen or len(u) > 2048:
            continue
        seen.add(u)
        out.append(u)
        if len(out) >= cap:
            break
    return out


def _link_title_from_url(url: str) -> str:
    try:
        path = unquote(urlparse(url).path or "")
        seg = path.strip("/").split("/")[-1]
        return seg or url
    except Exception:
        return url


def _filename_from_content_disposition(cd: str) -> str:
    if not cd:
        return ""
    m = re.search(r"filename\*=UTF-8''([^;]+)", cd, re.I)
    if m:
        return unquote(m.group(1).strip().strip('"'))
    m = re.search(r'filename="([^"]+)"', cd, re.I)
    if m:
        return m.group(1).strip()
    m = re.search(r"filename=([^;\s]+)", cd, re.I)
    if m:
        return m.group(1).strip().strip('"')
    return ""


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


def _url_allowed(url: str) -> bool:
    """Allow only known GeM/same-origin domains for linked docs."""
    try:
        host = urlparse(url).netloc.lower()
        return any(host == d or host.endswith("." + d) for d in ALLOWED_LINK_DOMAINS)
    except Exception:
        return False


def merge_allowed_pdf_urls(annotation_urls: List[str], text_urls: List[str], max_total: int) -> List[str]:
    """Deduplicate, keep annotation order first, then text-derived; only allowed domains."""
    seen: set = set()
    merged: List[str] = []
    for u in list(annotation_urls) + list(text_urls):
        u = _strip_url_trailing_junk((u or "").strip())
        if not u or u in seen:
            continue
        if not _url_allowed(u):
            continue
        seen.add(u)
        merged.append(u)
        if len(merged) >= max_total:
            break
    return merged


async def fetch_linked_document(url: str, timeout: float = 22.0) -> Dict[str, Any]:
    """Fetch one linked URL; return text + metadata for UI and agents."""
    meta: Dict[str, Any] = {
        "url": url,
        "text": "",
        "title": _link_title_from_url(url),
        "content_type": "",
        "char_count": 0,
        "ok": False,
        "error": None,
    }
    if not url or not url.strip():
        meta["error"] = "empty url"
        return meta
    _, _, _, snippet_cap = _pdf_enrich_limits()
    pdf_cap = min(max(snippet_cap, 40_000), 160_000)
    html_cap = min(70_000, max(snippet_cap, 50_000))
    try:
        async with httpx.AsyncClient(**httpx_client_kwargs({"timeout": timeout})) as client:
            resp = await client.get(url)
            resp.raise_for_status()
            content = resp.content
            ct = (resp.headers.get("content-type") or "").lower()
            meta["content_type"] = (ct.split(";")[0].strip() if ct else "") or "application/octet-stream"
            cd = resp.headers.get("content-disposition") or ""
            fn = _filename_from_content_disposition(cd)
            if fn:
                meta["title"] = fn
            if "pdf" in ct or (len(content) > 4 and content[:4] == b"%PDF"):
                text = extract_text_from_pdf(content)[:pdf_cap]
            else:
                try:
                    raw = content.decode("utf-8", errors="replace")
                except Exception:
                    raw = content.decode("latin-1", errors="replace")
                text = re.sub(r"<[^>]+>", " ", raw)
                text = re.sub(r"\s+", " ", text).strip()[:html_cap]
            meta["text"] = text
            meta["char_count"] = len(text)
            meta["ok"] = True
    except Exception as e:
        logger.warning("Fetch linked doc %s failed: %s", url[:70], e)
        meta["error"] = str(e)
    return meta


async def fetch_linked_document_text(url: str, timeout: float = 15.0) -> str:
    """Fetch a linked document (PDF or HTML) and return extracted text only."""
    doc = await fetch_linked_document(url, timeout=timeout)
    return doc.get("text") or ""


async def _gather_linked_documents(allowed: List[str]) -> Tuple[List[Dict[str, Any]], str]:
    """Parallel fetch with semaphore; build linked_documents rows and combined linked_document_text."""
    _, max_total_text, conc, snippet = _pdf_enrich_limits()
    sem = asyncio.Semaphore(conc)

    async def _one(link: str) -> Any:
        async with sem:
            return await fetch_linked_document(link)

    outcomes = await asyncio.gather(*(_one(u) for u in allowed), return_exceptions=True)
    linked_documents: List[Dict[str, Any]] = []
    parts: List[str] = []
    total_chars = 0

    for i, link in enumerate(allowed):
        item = outcomes[i]
        if isinstance(item, Exception):
            linked_documents.append(
                {
                    "url": link,
                    "text": "",
                    "title": _link_title_from_url(link),
                    "ok": False,
                    "error": str(item),
                    "content_type": "",
                    "char_count": 0,
                }
            )
            continue
        text = item.get("text") or ""
        snippet_text = (text[:snippet] + "…") if len(text) > snippet else text
        title = item.get("title") or _link_title_from_url(link)
        linked_documents.append(
            {
                "url": link,
                "text": snippet_text,
                "title": title,
                "ok": item.get("ok", False),
                "error": item.get("error"),
                "content_type": item.get("content_type") or "",
                "char_count": int(item.get("char_count") or len(text)),
            }
        )
        if text and total_chars < max_total_text:
            take = min(len(text), max_total_text - total_chars)
            parts.append(f"[{title}]\nURL: {link}\n{text[:take]}")
            total_chars += take

    return linked_documents, "\n\n---\n\n".join(parts)


async def download_pdf(url: str, bid_id: str, headers: Optional[Dict[str, str]] = None) -> Optional[str]:
    """
    Download PDF from URL, store in local/S3. Returns stored path/URL or None.
    """
    if not url or not url.strip():
        return None
    try:
        async with httpx.AsyncClient(**httpx_client_kwargs({"timeout": 30.0})) as client:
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
    Download bid PDF, extract text, discover URLs from annotations + plain text in PDF,
    then fetch linked annexures in parallel (allowed domains only).
    Returns: stored_path, pdf_text, linked_document_urls, linked_documents [{url, text, title, ...}], linked_document_text.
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
    md_cap, _, _, _ = _pdf_enrich_limits()
    fetch_cap = min(md_cap, max(1, int(max_linked_docs or md_cap)))
    try:
        async with httpx.AsyncClient(**httpx_client_kwargs({"timeout": 30.0})) as client:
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
            text_urls = extract_http_urls_from_pdf_text(result["pdf_text"])
            allowed = merge_allowed_pdf_urls(links, text_urls, fetch_cap)
            result["linked_document_urls"] = allowed

            if allowed:
                linked_docs, linked_text = await _gather_linked_documents(allowed)
                result["linked_documents"] = linked_docs
                result["linked_document_text"] = linked_text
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
        md_cap, _, _, _ = _pdf_enrich_limits()
        fetch_cap = min(md_cap, max(1, int(max_linked_docs or md_cap)))
        text_urls = extract_http_urls_from_pdf_text(result["pdf_text"])
        allowed = merge_allowed_pdf_urls(links, text_urls, fetch_cap)
        result["linked_document_urls"] = allowed
        if allowed:
            linked_docs, linked_text = await _gather_linked_documents(allowed)
            result["linked_documents"] = linked_docs
            result["linked_document_text"] = linked_text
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
