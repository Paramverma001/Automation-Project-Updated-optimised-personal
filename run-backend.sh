#!/usr/bin/env bash
# Run backend. Uses a venv to avoid "externally-managed-environment" (Homebrew Python).
set -e
cd "$(dirname "$0")/backend"

PYTHON=
for p in python3.12 python3.11 python3; do
  if command -v "$p" &>/dev/null; then
    PYTHON=$p
    break
  fi
done
if [ -z "$PYTHON" ]; then
  echo "No Python 3 found. Install Python 3.11 or 3.12 and try again."
  exit 1
fi

echo "Using: $($PYTHON --version)"

# Use venv so we don't hit "externally-managed-environment" on Homebrew Python
if [ ! -d venv ]; then
  echo "Creating virtual environment (backend/venv)..."
  "$PYTHON" -m venv venv
fi
source venv/bin/activate

if [ ! -f .env ]; then
  echo "backend/.env not found. Create it with: MYSQL_HOST, MYSQL_USER, MYSQL_PASSWORD, MYSQL_DATABASE, MONGODB_URI, SECRET_KEY, JWT_SECRET_KEY, CORS_ORIGINS"
  exit 1
fi

# Optional: run with SQLite (no MySQL) so you can see backend + frontend. Data is in-memory.
if [ "$TESTING" = "1" ]; then
  export TESTING=1
  [ -z "$MYSQL_PASSWORD" ] && export MYSQL_PASSWORD=dev
  echo "TESTING=1: using SQLite (in-memory). Data will not persist."
fi

echo "Installing dependencies..."
pip install -q -r requirements.txt
# Ensure export deps (DOCX/Excel) are installed
pip install -q python-docx openpyxl 2>/dev/null || true

echo "Installing Playwright Chromium (for GeM fetch)..."
python -m playwright install chromium 2>/dev/null || true

echo "Running migrations..."
set +e
MIG_OUTPUT=$(python -m alembic upgrade head 2>&1)
MIG_EXIT=$?
set -e
if [ "$MIG_EXIT" -eq 0 ]; then
  :
else
  if echo "$MIG_OUTPUT" | grep -q "already exists"; then
    echo "Tables already exist. Marking migrations as applied..."
    python -m alembic stamp head
    echo "Done. Starting backend..."
  else
    echo "$MIG_OUTPUT"
    echo ""
    echo "Migrations failed."
    echo ""
    echo "  Run this to see what's being used:"
    echo "    cd backend && python check_mysql.py"
    echo ""
    echo "  Option A – Run without MySQL (SQLite, data in-memory):"
    echo "    TESTING=1 ./run-backend.sh"
    echo ""
    echo "  Option B – Fix backend/.env: MYSQL_HOST, MYSQL_USER, MYSQL_PASSWORD, MYSQL_DATABASE"
    echo ""
    exit 1
  fi
fi

echo "Starting backend on http://127.0.0.1:8000 ..."
exec python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
