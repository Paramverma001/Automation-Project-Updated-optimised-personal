# GeM Bid Aggregation Platform

**Fetch bids from GeM BidPlus → save to MongoDB → show on frontend.** CrewAI agents: Scraper, Analyzer, Compliance, Writer. Phases 1–4 complete.

---

## Quick Start

**Terminal 1 – Backend:**
```bash
./run-backend.sh
```

**Terminal 2 – Frontend:**
```bash
./run-frontend.sh
```

**Browser:** http://localhost:5173 → Register → Login → All Bids → Fetch from GeM

---

## Setup (After Clone)

```bash
# 1. Copy env template
cp backend/.env.example backend/.env

# 2. Edit backend/.env with: MYSQL_*, MONGODB_URI, SECRET_KEY, JWT_SECRET_KEY
# Generate secrets: python3 -c "import secrets; print(secrets.token_hex(32))" (run twice)

# 3. Run backend + frontend (see Quick Start)
```

---

## Project Structure

```
├── backend/          # FastAPI, MySQL, MongoDB, AI agents
├── frontend/         # React (Vite)
├── run-backend.sh
├── run-frontend.sh
├── docker-compose.yml
└── backend/.env.example
```

---

## Data Storage

| Data | Where |
|------|-------|
| Users, orgs | MySQL |
| Bids | MongoDB (`raw_bids`) |
| PDFs | S3 or local (`backend/storage/`) |

---

## APIs

| Method | Path |
|--------|------|
| POST | /api/v1/auth/register, /auth/login |
| POST | /api/v1/bids/search |
| GET | /api/v1/bids |
| GET | /api/v1/bids/{id}/export-docx, /export-excel |
| GET | /api/v1/analytics/dashboard |
| GET | /api/v1/reports/summary |

**API docs:** http://localhost:8000/docs

---

## Production

- Set `ENVIRONMENT=production`, `DEBUG=False` in backend/.env
- Generate new SECRET_KEY, JWT_SECRET_KEY
- Set CORS_ORIGINS to your frontend URL
- Build frontend: `cd frontend && npm run build` → deploy `dist/`
