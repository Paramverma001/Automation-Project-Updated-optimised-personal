# GeM Bid Aggregation Platform

Fetch bids from GeM BidPlus, store in MongoDB, analyze with AI agents. FastAPI backend, React frontend.

---

## Running on your machine (Docker)

**What is Docker?** Docker runs the app and its databases (MySQL, MongoDB, Redis) in isolated “containers” on your machine. You don’t install MySQL/MongoDB/Redis manually—one command starts everything.

**What you need:** Install **Docker Desktop** (includes Docker and Docker Compose):  
- Mac/Windows: https://www.docker.com/products/docker-desktop  
- Linux: install Docker Engine and Docker Compose.

**Steps to run the project:**

1. Get the project (clone or copy the folder).
2. Open a terminal in the project root (the folder that contains `docker-compose.yml`).
3. Run:
   ```bash
   docker-compose up -d
   ```
4. Wait until all four containers are running (MySQL, MongoDB, Redis, Backend). Backend will be at **http://localhost:8000** (API docs: http://localhost:8000/docs).
5. Run the frontend on your machine (frontend is not in Docker):
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
6. Open **http://localhost:5173** in your browser → Register → Login → Bids → Fetch from GeM.

**Optional:** To use your own MySQL/MongoDB/S3/OpenAI credentials instead of the defaults, copy `backend/.env.example` to `backend/.env`, fill in your values, then run `docker-compose up -d` again. You can also create a `.env` file in the project root and set variables there (e.g. `MYSQL_PASSWORD`, `MONGODB_URI`, `SECRET_KEY`, `JWT_SECRET_KEY`).

---

## Run without Docker (local dev)

**Terminal 1 – Backend:**  
Requires MySQL and MongoDB (or use `TESTING=1` for SQLite + MongoDB only).

```bash
./run-backend.sh
# Or with SQLite (no MySQL): TESTING=1 ./run-backend.sh
```

**Terminal 2 – Frontend:**

```bash
./run-frontend.sh
```

**Browser:** http://localhost:5173 → Register → Login → Bids → Fetch from GeM

---

## Setup (first time)

```bash
cp backend/.env.example backend/.env
# Edit backend/.env: MYSQL_*, MONGODB_URI or MONGODB_HOST/USER/PASSWORD, SECRET_KEY, JWT_SECRET_KEY
# Optional: STORAGE_TYPE=s3, AWS_*, OPENAI_API_KEY
# Generate secrets: python3 -c "import secrets; print(secrets.token_hex(32))" (run twice for SECRET_KEY and JWT_SECRET_KEY)
```

---

## Project structure

```
├── backend/          FastAPI, MySQL, MongoDB, CrewAI agents
├── frontend/         React (Vite)
├── docker-compose.yml
├── run-backend.sh
└── run-frontend.sh
```

---

## Data storage

| Data       | Where                |
|-----------|----------------------|
| Users, orgs | MySQL               |
| Bids      | MongoDB (`raw_bids`) |
| PDFs      | S3 or local (`backend/storage/`) |

---

## APIs

| Method | Path |
|--------|------|
| POST   | /api/v1/auth/register, /auth/jwt/login |
| POST   | /api/v1/bids/search |
| GET    | /api/v1/bids |
| GET    | /api/v1/bids/{id}/export-docx, /export-excel |
| GET    | /api/v1/analytics/dashboard |
| GET    | /api/v1/reports/summary |

API docs: http://localhost:8000/docs

---

## Production

- Set `ENVIRONMENT=production`, `DEBUG=False` in backend `.env`
- Set strong `SECRET_KEY`, `JWT_SECRET_KEY` and `CORS_ORIGINS` to your frontend URL
- Build frontend: `cd frontend && npm run build` and deploy the `dist/` folder
