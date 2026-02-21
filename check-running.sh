#!/usr/bin/env bash
# Quick check: is backend/frontend running? What's the status?
set -e
cd "$(dirname "$0")"

echo "=== GeM Bid Platform - Status Check ==="
echo ""

# Backend
echo "Backend (http://127.0.0.1:8000):"
if curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:8000/health 2>/dev/null | grep -q 200; then
  echo "  ✅ Running"
  curl -s http://127.0.0.1:8000/health | head -1
else
  echo "  ❌ Not running or not reachable"
  echo "     Run: ./run-backend.sh"
  echo "     Or:  TESTING=1 ./run-backend.sh  (no MySQL needed)"
fi
echo ""

# Frontend
echo "Frontend (http://localhost:5173):"
if curl -s -o /dev/null -w "%{http_code}" http://localhost:5173 2>/dev/null | grep -q 200; then
  echo "  ✅ Running"
else
  echo "  ❌ Not running"
  echo "     Run: ./run-frontend.sh"
fi
echo ""

# Login test (if backend up)
if curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:8000/health 2>/dev/null | grep -q 200; then
  echo "API docs: http://127.0.0.1:8000/docs"
  echo ""
  echo "To test login:"
  echo "  1. Register at http://localhost:5173/register"
  echo "  2. Login at http://localhost:5173"
  echo "  3. Go to All Bids → Fetch from GeM (needs MongoDB for storage)"
fi
