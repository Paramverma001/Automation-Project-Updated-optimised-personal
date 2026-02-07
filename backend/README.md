# GeM Bid Aggregation Platform - Backend

## Phase 1: Foundation

FastAPI backend with authentication, user management, and organization CRUD.

---

## Quick Start

### Prerequisites

- Python 3.11+
- Docker & Docker Compose (recommended)
- MySQL 8.0+
- MongoDB 6.0+
- Redis 7.0+

### Option 1: Run with Docker (Recommended)

1. **Clone and navigate to project:**
   ```bash
   cd /Users/snehagarg/Documents/Automation_Gem
   ```

2. **Create environment file:**
   ```bash
   cp backend/.env.example backend/.env
   ```
   
   **Edit `backend/.env` and set your passwords:**
   ```bash
   MYSQL_PASSWORD=your_secure_password
   SECRET_KEY=your-secret-key-min-32-chars
   JWT_SECRET_KEY=your-jwt-secret-key-min-32-chars
   ```

3. **Start all services:**
   ```bash
   docker-compose up -d
   ```

4. **Check logs:**
   ```bash
   docker-compose logs -f backend
   ```

5. **Access the API:**
   - API: http://localhost:8000
   - Swagger Docs: http://localhost:8000/docs
   - ReDoc: http://localhost:8000/redoc

6. **Run migrations:**
   ```bash
   docker-compose exec backend alembic upgrade head
   ```

### Option 2: Run Locally (Development)

1. **Create virtual environment:**
   ```bash
   cd backend
   python -m venv venv
   source venv/bin/activate  # On Mac/Linux
   # or
   venv\Scripts\activate  # On Windows
   ```

2. **Install dependencies:**
   ```bash
   pip install -r requirements.txt
   ```

3. **Set up databases:**
   - Install and start MySQL 8.0
   - Install and start MongoDB 6.0
   - Install and start Redis 7.0

4. **Create environment file:**
   ```bash
   cp .env.example .env
   ```
   
   Edit `.env` with your local database credentials.

5. **Run migrations:**
   ```bash
   alembic upgrade head
   ```

6. **Start the server:**
   ```bash
   uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
   ```

---

## API Documentation

### Authentication Endpoints

```
POST   /api/v1/auth/register          # Register new user
POST   /api/v1/auth/login             # Login (get JWT token)
POST   /api/v1/auth/logout            # Logout
POST   /api/v1/auth/forgot-password   # Request password reset
POST   /api/v1/auth/reset-password    # Reset password with token
GET    /api/v1/auth/verify/{token}    # Verify email
```

### User Endpoints

```
GET    /api/v1/users/me               # Get current user
PATCH  /api/v1/users/me               # Update current user
```

### Organization Endpoints

```
GET    /api/v1/organizations          # List user's organizations
POST   /api/v1/organizations          # Create organization
GET    /api/v1/organizations/{id}     # Get organization details
PATCH  /api/v1/organizations/{id}     # Update organization
DELETE /api/v1/organizations/{id}     # Delete organization
```

---

## Testing the API

### 1. Register a New User

```bash
curl -X POST "http://localhost:8000/api/v1/auth/register" \
  -H "Content-Type: application/json" \
  -d '{
    "email": "test@example.com",
    "password": "SecurePass123!"
  }'
```

### 2. Login

```bash
curl -X POST "http://localhost:8000/api/v1/auth/login" \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -d "username=test@example.com&password=SecurePass123!"
```

Response:
```json
{
  "access_token": "eyJhbGc...",
  "token_type": "bearer"
}
```

### 3. Get Current User

```bash
curl -X GET "http://localhost:8000/api/v1/users/me" \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN"
```

### 4. Create Organization

```bash
curl -X POST "http://localhost:8000/api/v1/organizations" \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Test Company Pvt Ltd",
    "organization_type": "PRIVATE",
    "gstin": "27AABCU9603R1ZM",
    "pan": "AABCU9603R",
    "email": "contact@testcompany.com"
  }'
```

---

## Database Migrations

### Create a new migration:
```bash
alembic revision --autogenerate -m "description"
```

### Apply migrations:
```bash
alembic upgrade head
```

### Rollback migration:
```bash
alembic downgrade -1
```

---

## Project Structure

```
backend/
├── app/
│   ├── api/
│   │   └── v1/
│   │       ├── auth.py              # Authentication setup
│   │       └── organizations.py     # Organization endpoints
│   ├── models/
│   │   ├── user.py                  # User models
│   │   └── organization.py          # Organization models
│   ├── schemas/
│   │   ├── user.py                  # User schemas
│   │   ├── organization.py          # Organization schemas
│   │   └── common.py                # Common response schemas
│   ├── services/
│   │   └── organization_service.py  # Business logic
│   ├── utils/
│   │   └── security.py              # Password hashing
│   ├── config.py                    # Configuration
│   ├── database.py                  # Database connections
│   ├── dependencies.py              # DI utilities
│   └── main.py                      # FastAPI app
├── alembic/                         # Database migrations
├── tests/                           # Test files
├── requirements.txt                 # Dependencies
├── Dockerfile                       # Docker image
└── .env.example                     # Environment template
```

---

## Security

- Passwords hashed with bcrypt
- JWT tokens for authentication
- UUID primary keys
- CORS configured
- SQL injection protection (SQLAlchemy)
- Input validation (Pydantic)

---

## Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `DEBUG` | Enable debug mode | `True` |
| `MYSQL_HOST` | MySQL server host | `localhost` |
| `MYSQL_PASSWORD` | MySQL password | *required* |
| `MONGODB_HOST` | MongoDB host | `localhost` |
| `SECRET_KEY` | App secret key | *required* |
| `JWT_SECRET_KEY` | JWT secret | *required* |

See `.env.example` for complete list.

---

## Code Quality

### Format code:
```bash
black app/
```

### Lint:
```bash
flake8 app/
```

### Type checking:
```bash
mypy app/
```

---

## Troubleshooting

### Database connection issues:

```bash
# Check if databases are running
docker-compose ps

# View logs
docker-compose logs mysql
docker-compose logs mongodb

# Restart services
docker-compose restart
```

### Migration errors:

```bash
# Reset database (development only!)
docker-compose down -v
docker-compose up -d
alembic upgrade head
```

---

## Next Steps (Phase 2)

- [ ] Bid models and CRUD
- [ ] CrewAI agents integration
- [ ] Celery background tasks
- [ ] PDF parsing
- [ ] File storage (MinIO/S3)

---

## Support

For issues or questions, refer to the main project documentation.

---

**Phase 1 Status:** **COMPLETE** 

Ready for frontend integration!
