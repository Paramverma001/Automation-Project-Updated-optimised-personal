# Production Architecture & Workflow Guide

 This document explains the **"What, Where, and How"** of our codebase, verifying alignment with the Software Development Plan.

---

## 1. Project Structure Verification
We are following a **Modular Service-Oriented Architecture**.

| Directory | Role in Production | Alignment with Docs? |
| :--- | :--- | :--- |
| `app/main.py` | **Entry Point:** Initializes server, middleware (CORS), and database connections. | Yes (FastAPI Setup) |
| `app/api/` | **Controllers:** Handles HTTP requests, parses parameters, and sends responses. Contains NO business logic. | Yes (API Layer) |
| `app/services/` | **Service Layer:** Contains the *actual logic*. Calls DB, 3rd party APIs, or AI Agents. | Yes (Business Logic) |
| `app/schemas/` | **DTOs (Data Transfer Objects):** Uses Pydantic to validate data entering/leaving the system. | Yes (Validation) |
| `app/models/` | **Data Layer:** SQLAlchemy classes that map directly to MySQL tables. | Yes (ORM) |
| `app/utils/` | **Helpers:** Shared utilities like Security/hashing. | Yes (Utils) |
| `alembic/` | **Database Migrations:** Version control for the database schema. | Yes (Infrastructure) |

---

## 2. The "Production feature Workflow"
"How do we add a new feature?"

Follow this cycle for every single feature (e.g., adding `Bids`):

### Phase A: Data Definition (The Foundation)
1.  **Create Model (`app/models/bid.py`):** Define the SQL table columns.
2.  **Make Migration (`alembic`):** Generate the SQL script to update the real DB.

### Phase B: Data Validation (The Guard)
3.  **Create Schema (`app/schemas/bid.py`):** Define what fields the Frontend *must* send (e.g., title is required, price > 0).

### Phase C: Business Logic (The Brain)
4.  **Create Service (`app/services/bid_service.py`):** Write the code to save to DB, check duplications, or trigger AI analysis.

### Phase D: Exposure (The Door)
5.  **Create Route (`app/api/v1/bids.py`):** Create the endpoint `@router.post("/bids")` that calls the Service.

---

## 3. Collaboration in Production (Remote)
Since this is a distributed production team:

1.  **Source Control (Git):** 
    - You push this code to a repository (GitHub/GitLab).
    - Your frontend developer pulls it.
2.  **Local Execution:** 
    - They run the backend on **their** machine using `uvicorn`.
    - They connect their frontend to `localhost:8000` (their own localhost).
3.  **Why?** 
    - This is the only scalable way. Sharing IP addresses is risky and fragile. Sharing code is professional.

---

## Final Verification
Your current codebase (`Phase 1`) perfectly implements the **User Management** and **Organization Management** modules using this exact structure.
