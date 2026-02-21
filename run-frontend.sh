#!/usr/bin/env bash
# Run frontend (use npm; node required)
set -e
cd "$(dirname "$0")/frontend"

if ! command -v npm &>/dev/null; then
  echo "npm not found. Install Node.js and try again."
  exit 1
fi

echo "Using node: $(node --version), npm: $(npm --version)"
if [ ! -f .env ]; then
  cp .env.example .env
  echo "Created frontend/.env from .env.example."
fi
echo "Installing dependencies..."
npm install

echo "Starting frontend on http://localhost:5173 ..."
exec node node_modules/vite/bin/vite.js
