#!/usr/bin/env python3
"""
Run full PDF enrichment on a local PDF (e.g. GeM-Bidding-9013508.pdf).
Extracts all text, all clickable links, fetches every linked document (GeM domains).
Output: summary + optional JSON so AI/vendor has everything without reading the PDF.

Usage (from backend/):
  python scripts/enrich_local_pdf.py /path/to/GeM-Bidding-9013508.pdf
  python scripts/enrich_local_pdf.py /path/to/file.pdf --json out.json
"""

import argparse
import asyncio
import json
import sys
from pathlib import Path

# Run from backend/
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.services.pdf_service import enrich_pdf_content, MAX_LINKED_DOCS_DEFAULT


async def main() -> None:
    parser = argparse.ArgumentParser(description="Enrich local PDF: extract all links and linked document content")
    parser.add_argument("pdf_path", type=Path, help="Path to the PDF file")
    parser.add_argument("--json", type=Path, default=None, help="Optional: write full result to this JSON file")
    parser.add_argument("--max-links", type=int, default=MAX_LINKED_DOCS_DEFAULT, help=f"Max linked docs to fetch (default {MAX_LINKED_DOCS_DEFAULT})")
    args = parser.parse_args()

    path = args.pdf_path
    if not path.is_file():
        print(f"Error: not a file: {path}", file=sys.stderr)
        sys.exit(1)

    content = path.read_bytes()
    if len(content) < 100:
        print("Error: PDF too small", file=sys.stderr)
        sys.exit(1)

    print(f"Processing: {path.name} ({len(content)} bytes)")
    result = await enrich_pdf_content(content, max_linked_docs=args.max_links)

    pdf_text = result.get("pdf_text") or ""
    all_links = result.get("all_links") or []
    linked_urls = result.get("linked_document_urls") or []
    linked_docs = result.get("linked_documents") or []
    linked_text = result.get("linked_document_text") or ""

    print(f"\n--- Summary ---")
    print(f"PDF text length: {len(pdf_text)} chars")
    print(f"All clickable links: {len(all_links)}")
    for i, u in enumerate(all_links[:15], 1):
        print(f"  {i}. {u[:80]}{'...' if len(u) > 80 else ''}")
    if len(all_links) > 15:
        print(f"  ... and {len(all_links) - 15} more")
    print(f"Fetched linked docs (allowed domains): {len(linked_urls)}")
    print(f"Linked document text total: {len(linked_text)} chars")
    print(f"\nFirst 500 chars of PDF text:\n{pdf_text[:500]}...")
    if linked_text:
        print(f"\nFirst 400 chars of linked content:\n{linked_text[:400]}...")

    if args.json:
        out = {
            "pdf_text": pdf_text,
            "all_links": all_links,
            "linked_document_urls": linked_urls,
            "linked_documents": [{"url": d["url"], "text": d["text"][:50000]} for d in linked_docs],
            "linked_document_text": linked_text,
        }
        args.json.write_text(json.dumps(out, indent=2, ensure_ascii=False), encoding="utf-8")
        print(f"\nFull result written to: {args.json}")


if __name__ == "__main__":
    asyncio.run(main())
