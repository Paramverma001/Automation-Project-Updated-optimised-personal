# GeM Bid Aggregation Platform (Backend)

An intelligent platform that aggregates government tenders, analyzes requirements using AI, and assists in bid preparation.

## Project Overview
This repository contains the **Backend Service** built with **FastAPI**. It handles:
- User Authentication & Management (RBAC)
- Organization Management (Multi-tenant support)
- Secure Data Storage (MySQL + MongoDB)
- API Services for the Frontend Dashboard

## Technology Stack
- **Framework:** FastAPI (Python 3.11+)
- **Database (Relational):** MySQL 8.0
- **Database (Document):** MongoDB
- **Authentication:** JWT (JSON Web Tokens) with Argon2 Hashing
- **Migrations:** Alembic
- **Documentation:** Swagger UI / OpenAPI

## Quick Start (Local Development)

### Prerequisites
- Python 3.11+
- MySQL Server
- MongoDB Server

### 1. Installation
```bash
# Clone the repository
git clone <repository_url>
cd backend

# Create virtual environment
python -m venv venv
source venv/bin/activate  # On Windows: venv\Scripts\activate

# Install dependencies
pip install -r requirements.txt
```

### 2. Configuration
Create a `.env` file in the `backend/` directory:
```env
DATABASE_URL=mysql+pymysql://root:password@localhost/gem_bids
SECRET_KEY=your_secret_key_here
```

### 3. Run Migrations
Initialize the database tables:
```bash
alembic upgrade head
```

### 4. Start the Server
```bash
uvicorn app.main:app --reload
```
The API will be available at: **http://localhost:8000**
API Documentation: **http://localhost:8000/docs**

## Project Structure
```
backend/
├── app/
│   ├── api/          # API Route Controllers
│   ├── models/       # Database Models (SQLAlchemy)
│   ├── schemas/      # Pydantic Data Schemas
│   ├── services/     # Business Logic Layer
│   └── utils/        # Security & Helpers
├── alembic/          # Database Migrations
└── tests/            # Unit Tests
```
