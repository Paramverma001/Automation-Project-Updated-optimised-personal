"""
CrewAI PDF Parser Tool – per doc 5.2.2 Bid Analyzer Agent.
Extracts text from PDF for analysis.
"""

import io
import logging
from typing import Optional, Type

logger = logging.getLogger(__name__)

try:
    from crewai.tools import BaseTool
    from pydantic import BaseModel, Field
    HAS_CREWAI = True
except ImportError:
    BaseTool = object  # type: ignore
    BaseModel = object  # type: ignore
    Field = None
    HAS_CREWAI = False


def extract_pdf_text(content: bytes) -> str:
    """Extract text from PDF bytes."""
    try:
        import pdfplumber
        with pdfplumber.open(io.BytesIO(content)) as pdf:
            parts = []
            for page in pdf.pages[:30]:
                t = page.extract_text()
                if t:
                    parts.append(t)
            return "\n\n".join(parts)[:50000] if parts else ""
    except Exception as e:
        logger.warning(f"PDF parse failed: {e}")
        return ""


if HAS_CREWAI and Field:

    class PdfParserInput(BaseModel):
        """Input for PDF parser."""
        content_base64: Optional[str] = Field(default="", description="Base64-encoded PDF content")
        url: Optional[str] = Field(default="", description="URL to fetch PDF from")

    class PdfParserTool(BaseTool):
        """Extract text from PDF for bid analysis."""
        name: str = "pdf_parser"
        description: str = "Extracts text from PDF documents. Use for bid document analysis."
        args_schema: Type[BaseModel] = PdfParserInput

        def _run(self, content_base64: str = "", url: str = "") -> str:
            if url:
                import httpx
                try:
                    resp = httpx.get(url, timeout=15)
                    resp.raise_for_status()
                    content = resp.content
                except Exception as e:
                    return f"Failed to fetch PDF: {e}"
            elif content_base64:
                import base64
                try:
                    content = base64.b64decode(content_base64)
                except Exception:
                    return "Invalid base64"
            else:
                return "Provide content_base64 or url"
            return extract_pdf_text(content) or "No text extracted"
else:
    PdfParserTool = None  # type: ignore
