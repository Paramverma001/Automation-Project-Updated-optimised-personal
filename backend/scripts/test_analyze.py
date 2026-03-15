#!/usr/bin/env python3
"""
Test AI analysis flow end-to-end. Run from backend/ with venv activated:
  python scripts/test_analyze.py

Verifies: OPENAI_API_KEY loaded, bids in DB, analyze runs successfully.
"""
import asyncio
import sys
from pathlib import Path

# Ensure backend is on path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

async def main():
    from app.config import settings
    from app.services.bid_service import list_bids, run_analyze_for_bid

    print("1. Checking OPENAI_API_KEY...")
    if not settings.OPENAI_API_KEY:
        print("   FAIL: OPENAI_API_KEY not set. Add it to backend/.env and restart.")
        return 1
    print("   OK (key loaded)")

    print("2. Fetching bids from DB...")
    bids = await list_bids(limit=1)
    if not bids:
        print("   FAIL: No bids in MongoDB. Fetch bids from GeM first (All Bids > Fetch from GeM).")
        return 1
    bid_id = bids[0]["_id"]
    print(f"   OK (using bid {bid_id[:12]}...)")

    print("3. Running AI analysis (30-60 sec)...")
    try:
        result = await run_analyze_for_bid(bid_id)
    except Exception as e:
        print(f"   FAIL: {e}")
        return 1

    if "error" in result:
        print(f"   FAIL: {result['error']}")
        return 1

    analysis = result.get("analysis", {})
    compliance = result.get("compliance", {})
    if analysis.get("error"):
        print(f"   FAIL (analysis): {analysis['error']}")
        return 1

    reqs = analysis.get("key_requirements", [])
    status = compliance.get("status", "?")
    print(f"   OK: {len(reqs)} requirements, compliance={status}")
    print("\nBackend AI analysis works. If the UI still fails:")
    print("  - Restart backend: uvicorn app.main:app --reload --port 8000")
    print("  - Check browser console (F12) for errors")
    print("  - Ensure you're logged in")
    return 0

if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
