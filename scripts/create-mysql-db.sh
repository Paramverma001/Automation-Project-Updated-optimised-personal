#!/bin/bash
# Create MySQL gem_bids database. Run if backend fails with "Unknown database 'gem_bids'"
# Usage: ./scripts/create-mysql-db.sh
# Or: mysql -u root -p -e "CREATE DATABASE IF NOT EXISTS gem_bids;"

set -e
cd "$(dirname "$0")/.."

# Load .env from backend if present
if [ -f backend/.env ]; then
  export $(grep -v '^#' backend/.env | xargs)
fi

MYSQL_USER="${MYSQL_USER:-root}"
MYSQL_PASSWORD="${MYSQL_PASSWORD}"
MYSQL_HOST="${MYSQL_HOST:-localhost}"
MYSQL_DATABASE="${MYSQL_DATABASE:-gem_bids}"

if [ -z "$MYSQL_PASSWORD" ]; then
  echo "Set MYSQL_PASSWORD in backend/.env or pass as env var"
  exit 1
fi

echo "Creating database $MYSQL_DATABASE on $MYSQL_HOST..."
mysql -h "$MYSQL_HOST" -u "$MYSQL_USER" -p"$MYSQL_PASSWORD" -e "CREATE DATABASE IF NOT EXISTS \`$MYSQL_DATABASE\`;"
echo "Done. You can now start the backend."
