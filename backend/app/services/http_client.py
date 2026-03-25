"""Shared httpx SSL settings for outbound HTTPS (GeM, PDFs, linked docs)."""

import logging
from typing import Any, Dict, Optional, Union

from app.config import settings

logger = logging.getLogger(__name__)


def get_httpx_verify() -> Union[bool, str]:
    """
    Return httpx `verify` value: True, False, or path to a PEM CA bundle.
    Set HTTP_CLIENT_VERIFY_SSL=false for self-signed / corporate MITM (dev only).
    Set HTTP_CLIENT_CA_BUNDLE=/path/to/corp-ca.pem to trust an internal CA.
    """
    if not getattr(settings, "HTTP_CLIENT_VERIFY_SSL", True):
        logger.warning(
            "HTTP_CLIENT_VERIFY_SSL=false — TLS verification disabled for outbound HTTP. "
            "Use only in development or with a trusted network."
        )
        return False
    bundle = (getattr(settings, "HTTP_CLIENT_CA_BUNDLE", None) or "").strip()
    if bundle:
        return bundle
    return True


def httpx_client_kwargs(extra: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    """Defaults for AsyncClient: verify + follow_redirects; merge `extra` (e.g. timeout, headers)."""
    kw: Dict[str, Any] = {
        "verify": get_httpx_verify(),
        "follow_redirects": True,
    }
    if extra:
        kw.update(extra)
    return kw

