# GeM Bid Aggregation Platform

AI-powered system to discover, analyze, and respond to government tenders from GeM BidPlus.
FastAPI backend with CrewAI agents, React frontend, MongoDB + MySQL + Qdrant.

---

## Quick Start (Docker – recommended)

Docker runs all services (MySQL, MongoDB, Redis, Qdrant, backend, frontend) in containers.

**Prerequisites:** [Docker Desktop](https://www.docker.com/products/docker-desktop)

```bash
# 1. Clone and enter the repo
git clone <your-repo-url>
cd Automation_Gem

# 2. Create backend .env (REQUIRED – never commit this file)
cp backend/.env.example backend/.env
# Edit backend/.env – set MYSQL_PASSWORD, SECRET_KEY, JWT_SECRET_KEY, OPENAI_API_KEY
# Generate secrets:  python3 -c "import secrets; print(secrets.token_hex(32))"

# 3. Start everything
docker compose up -d --build

# 4. Open the app
# Frontend:  http://localhost       (port 80, Nginx)
# Backend:   http://localhost:8000  (API docs: http://localhost:8000/docs)
```

Register a user, log in, go to **Bids -> Fetch from GeM** with a keyword.

---

## Local Dev (without Docker)

**Requirements:** Python 3.11+, Node 18+, MySQL, MongoDB, Redis.

```bash
# 1. Create backend .env
cp backend/.env.example backend/.env
# Edit: set MYSQL_PASSWORD, SECRET_KEY, JWT_SECRET_KEY at minimum

# 2. Backend (terminal 1)
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000

# 3. Frontend (terminal 2)
cd frontend
npm install
npm run dev
# -> http://localhost:5173
```

### Running Tests

```bash
cd backend
source .venv/bin/activate
pip install "setuptools<81" argon2-cffi   # required for password hashing in tests
TESTING=1 pytest tests/ -v
```

### Celery (scheduled scraping – optional)

```bash
# Requires Redis running
cd backend && celery -A app.tasks.celery_app worker --loglevel=info --beat
```

---

## Environment Variables

All config is in `backend/.env`. Copy `backend/.env.example` and fill in values.

| Variable | Required | Description |
|----------|----------|-------------|
| `MYSQL_PASSWORD` | Yes | MySQL root password |
| `SECRET_KEY` | Yes | App secret (generate with `secrets.token_hex(32)`) |
| `JWT_SECRET_KEY` | Yes | JWT signing key (generate separately) |
| `MONGODB_URI` | No | Full MongoDB URI (for Atlas); leave empty for local |
| `OPENAI_API_KEY` | No | For AI analysis agents (analyzer, compliance, market, decision) |
| `QDRANT_HOST` / `QDRANT_PORT` | No | Qdrant vector DB for bid similarity (default: localhost:6333) |
| `SMTP_HOST/USER/PASSWORD` | No | For email notifications and password reset |
| `STORAGE_TYPE` | No | `local` (default) or `s3` for PDF storage |

See `backend/.env.example` for the full list with descriptions.

---

## Architecture

```
Frontend (React/Vite + Tailwind)
  |
  v  /api/* proxied via Nginx
Backend (FastAPI)
  |-- JWT Auth (fastapi-users, MySQL)
  |-- Bid Services (MongoDB)
  |-- AI Agents (CrewAI + OpenAI)
  |      Scraper -> Analyzer -> Compliance -> Writer -> Decision -> Market
  |-- Vector Search (Qdrant + OpenAI embeddings)
  |-- Notifications (WebSocket + polling fallback)
  |-- Document Export (DOCX, Excel, PDF via reportlab)
  |-- Celery (scheduled scraping via Redis)
```

### How the Bid Flow Works

1. **Fetch Bids** – User enters a keyword, backend scrapes GeM BidPlus, downloads PDFs
   and all external links at fetch time, extracts text, stores everything in MongoDB.
2. **AI Analysis** – User clicks "Analyze" on a bid. The analyzer agent reads the stored
   PDF text + linked documents and produces a structured analysis (requirements, summary).
3. **Compliance Check** – Compliance agent evaluates eligibility against bid requirements.
4. **Go/No-Go Decision** – Decision agent scores the bid and recommends pursue/skip.
5. **Export** – User exports bid pack as DOCX, Excel, PDF, or a combined ZIP.
6. **Notifications** – New bids matching alert keywords trigger in-app and email alerts.

---

## Project Structure

```
├── backend/                 FastAPI, CrewAI agents, services
│   ├── app/
│   │   ├── api/v1/          Route handlers (auth, bids, analytics, templates, notifications)
│   │   ├── agents/          AI agents (scraper, analyzer, compliance, writer, decision, market)
│   │   ├── services/        Business logic (bid, response, analytics, PDF, vector, alert, WS)
│   │   ├── models/          SQLAlchemy models (user, organization)
│   │   ├── tasks/           Celery scheduled tasks
│   │   └── utils/           Helpers (security, email)
│   ├── tests/               Pytest test suite (auth, bids, templates, analytics, vector, docs)
│   ├── Dockerfile
│   └── requirements.txt
├── frontend/                React (Vite) + Tailwind CSS
│   ├── src/
│   │   ├── pages/           Dashboard, AllBids, Responses, Analytics, Settings, ...
│   │   ├── store/           Context providers (Auth, Bid, Response, Org)
│   │   ├── services/        API client wrappers (bidService, analyticsService, ...)
│   │   └── components/      Reusable UI (Card, StatusBadge, navbar, layout)
│   ├── Dockerfile
│   └── nginx.conf
├── docker-compose.yml       All services: MySQL, MongoDB, Redis, Qdrant, backend, frontend
└── README.md                This file
```

---

## Data Storage

| Data | Store |
|------|-------|
| Users, organizations, memberships | MySQL (SQLAlchemy + Alembic) |
| Bids, analysis, compliance, decisions | MongoDB (`raw_bids`) |
| Responses, documents, quotes | MongoDB (`responses`) |
| Document templates | MongoDB (`document_templates`) |
| Notifications | MongoDB (`notifications`) |
| User alert preferences | MongoDB (`user_preferences`) |
| Bid embeddings (similarity search) | Qdrant (`bid_embeddings`) |
| PDFs and scraped documents | Local (`backend/storage/`) or S3 |

---

## Key APIs

| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/v1/auth/register` | Register user |
| POST | `/api/v1/auth/jwt/login` | Login (JWT) |
| POST | `/api/v1/bids/search` | Fetch bids from GeM by keyword |
| GET | `/api/v1/bids` | List stored bids (filter by keyword) |
| POST | `/api/v1/bids/{id}/analyze` | Run AI analysis on a bid |
| POST | `/api/v1/bids/{id}/decision` | Run Go/No-Go decision |
| GET | `/api/v1/bids/{id}/similar` | Find similar bids (Qdrant) |
| GET | `/api/v1/bids/{id}/export-pdf` | Export bid as PDF |
| GET | `/api/v1/bids/{id}/export-docx` | Export bid as Word doc |
| GET | `/api/v1/bids/{id}/export-excel` | Export compliance as Excel |
| GET | `/api/v1/bids/{id}/vendor-pack` | ZIP with Word + Excel |
| GET | `/api/v1/templates` | List document templates |
| GET | `/api/v1/analytics/dashboard` | Dashboard stats |
| GET/PUT | `/api/v1/notifications/preferences` | Alert preferences |
| WS | `/api/v1/notifications/ws?token=...` | Real-time notifications |

Full interactive API docs: `http://localhost:8000/docs`

---

## Production Deployment

```bash
# backend/.env
ENVIRONMENT=production
DEBUG=False
SECRET_KEY=<strong-random-value>
JWT_SECRET_KEY=<strong-random-value>
CORS_ORIGINS=https://your-domain.com
FRONTEND_PUBLIC_URL=https://your-domain.com
API_PUBLIC_URL=https://api.your-domain.com

# frontend/.env (or build-time env vars when using Docker)
# When frontend and API are on different domains, set:
VITE_API_BASE_URL=https://api.your-domain.com/api/v1
```

**Build and run:**
```bash
docker compose up -d --build
```

The frontend container serves the built React app via Nginx on port 80.
Nginx proxies `/api/` requests to the backend container.

**Production checklist:**
- Set `CORS_ORIGINS` to your frontend URL (e.g. `https://app.example.com`)
- Set `VITE_API_BASE_URL` if API is on a different domain (e.g. `https://api.example.com/api/v1`)
- Use strong `SECRET_KEY` and `JWT_SECRET_KEY` (32+ bytes)

For custom domains, put a reverse proxy (Cloudflare, Nginx, Caddy) in front.

---

## Security Notes

- **No secrets in code** – all credentials come from `.env` (never committed).
- **JWT auth** on all API endpoints (except health check).
- **Rate limiting** on AI endpoints to control OpenAI costs.
- **Input validation** via Pydantic on all request bodies.
- **CORS** restricted to configured origins in production.
- **Error boundary** in frontend catches unhandled React errors.

---

## Development Phases

| Phase | Status |
|-------|--------|
| 1. Foundation (auth, users, orgs, Docker) | Done |
| 2. Bid Discovery & Storage (scraper, PDF, Celery) | Done |
| 3. AI Analysis (analyzer, LLM, Qdrant similarity, requirements viz) | Done |
| 4. Bid Response (compliance, Go/No-Go, templates) | Done |
| 5. Document Generation (DOCX, Excel, PDF) | Done |
| 6. Analytics & Intelligence (charts, market analysis) | Done |
| 7. Notifications & Alerts (WebSocket, email, alert rules) | Done |
| 8. Browser Extension | Not started |
| 9. Testing (unit tests for all phases) | Done |
| 10. Deployment & Launch | Docker ready, no CI/CD yet |
