#!/usr/bin/env bash
# Run Celery worker + beat for scheduled GeM scraping (per doc Module 3).
# Requires: Redis running, backend/.env with MONGODB_URI, REDIS_HOST.

set -e
cd "$(dirname "$0")"

if [[ ! -f backend/.env ]]; then
  echo "backend/.env not found. Create it first."
  exit 1
fi

cd backend
source venv/bin/activate 2>/dev/null || true
export $(grep -v '^#' .env | xargs)

echo "Starting Celery worker + beat (scheduled GeM scrape)..."
echo "Redis: ${REDIS_HOST:-localhost}:${REDIS_PORT:-6379}"
echo ""

celery -A app.celery_app worker --loglevel=info -B
