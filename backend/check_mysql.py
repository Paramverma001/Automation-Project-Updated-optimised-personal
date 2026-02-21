#!/usr/bin/env python3
"""Check MySQL connection. Run from backend/ with: python check_mysql.py"""
import os
import sys
from pathlib import Path

# Load .env
try:
    from dotenv import load_dotenv
    load_dotenv(Path(__file__).parent / ".env")
except ImportError:
    pass

host = os.environ.get("MYSQL_HOST", "localhost")
port = os.environ.get("MYSQL_PORT", "3306")
user = os.environ.get("MYSQL_USER", "root")
db = os.environ.get("MYSQL_DATABASE", "gem_bids")
pwd = os.environ.get("MYSQL_PASSWORD", "")

print("MySQL connection check:")
print(f"  MYSQL_HOST={host}")
print(f"  MYSQL_PORT={port}")
print(f"  MYSQL_USER={user}")
print(f"  MYSQL_DATABASE={db}")
print(f"  MYSQL_PASSWORD={'***' if pwd else '(not set)'}")
print()

if host == "localhost":
    print("  ⚠️  MYSQL_HOST is 'localhost' - you are connecting to MySQL on THIS Mac.")
    print("      If sir's MySQL is on a REMOTE server (cloud), set MYSQL_HOST to sir's host!")
    print("      Example: MYSQL_HOST=db.xxxxx.rds.amazonaws.com")
    print()

try:
    import pymysql
    conn = pymysql.connect(
        host=host,
        port=int(port),
        user=user,
        password=pwd,
        database=db,
        connect_timeout=5,
    )
    conn.close()
    print("  ✅ Connection successful!")
    sys.exit(0)
except Exception as e:
    print(f"  ❌ Connection failed: {e}")
    if "Access denied" in str(e) and host == "localhost":
        print()
        print("  If using sir's REMOTE MySQL:")
        print("    1. Sir's host is NOT localhost. Set MYSQL_HOST to sir's server address.")
        print("    2. Edit backend/.env and set MYSQL_HOST=xxx (sir's host)")
    sys.exit(1)
