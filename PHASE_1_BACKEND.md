# Phase 1: Backend Architecture & Implementation

**Status:** Completed
**Module:** Foundation (Authentication & Organization Management)

This document outlines the architectural decisions and implementation details for Phase 1 of the GeM Bid Aggregation Platform.

---

## Technical Architecture
We adopted a **Modular Service-Oriented Architecture (SOA)** using FastAPI.

### 1. Security (Authentication)
We prioritized security by using industry-standard libraries:
- **Hashing:** Replaced standard `bcrypt` with **Argon2** (PHC winner) for robust password protection.
- **Tokens:** Implemented **JWT (JSON Web Tokens)** for stateless authentication.
- **Library:** `fastapi-users` manages the auth lifecycle (Register -> Verify -> Login -> Token).

### 2. Database Design
We use a **Hybrid Database Model**:
- **MySQL (Relational):** Stores structured data:
  - Users (`users`, `user_profiles`)
  - Organizations (`organizations`, `organization_members`)
  - Permissions (RBAC)
- **MongoDB (Document):** Configured for storing unstructured bid documents and scrape data.
- **Alembic:** Handles database migrations to ensure schema consistency.

---

## API Integration Guide (For Frontend)

### Base URL
All API requests should be sent to:
`http://localhost:8000/api/v1`

### 1. Authentication Flow
The frontend must implement the following flow:

**Step A: Register User**
- **Endpoint:** `POST /auth/register`
- **Body:** `{ "email": "user@example.com", "password": "SecurePassword123" }`
- **Response:** `201 Created`

**Step B: Login (Get Token)**
- **Endpoint:** `POST /auth/login`
- **Content-Type:** `application/x-www-form-urlencoded`
- **Body:** `username=user@example.com&password=SecurePassword123`
- **Response:**
  ```json
  {
    "access_token": "eyJhbGciOiJIUzI1Ni...",
    "token_type": "bearer"
  }
  ```
> **Critical:** Store this `access_token` securely (localStorage or HTTPOnly Cookie).

**Step C: Authenticated Requests**
For all protected routes (e.g., creating an organization), include the token in the header:
```http
Authorization: Bearer <your_access_token>
```

### 2. Key Endpoints

| Method | Endpoint | Description | Auth Required? |
| :--- | :--- | :--- | :--- |
| `GET` | `/users/me` | Get current user profile | Yes 🔒 |
| `POST` | `/organizations` | Create a new organization | Yes 🔒 |
| `GET` | `/organizations` | List user's organizations | Yes 🔒 |
| `GET` | `/organizations/{id}` | Get organization details | Yes 🔒 |

---

## Deliverables Checklist
- [x] **FastAPI Project Setup:** Modular folder structure implemented.
- [x] **User Management:** Registration, Login, Profile Management.
- [x] **Database Connectivity:** Async MySQL + MongoDB drivers configured.
- [x] **Security:** Password hashing and JWT issuance verified.
- [x] **Documentation:** Auto-generated Swagger UI available at `/docs`.

## Next Steps (Phase 2)
- Build `Bid Management` module.
- Implement `Scraper Agent` using CrewAI.
- Create `Document Analysis` service.
