#!/bin/bash

# GeM Bid Platform - Setup Script
# Phase 1: Foundation

set -e

echo "GeM Bid Aggregation Platform - Phase 1 Setup"
echo "================================================"
echo ""

# Check if .env exists
if [ ! -f backend/.env ]; then
    echo "Creating backend/.env from .env.example..."
    cp backend/.env.example backend/.env
    echo "Please edit backend/.env and set your passwords!"
    echo ""
fi

# Check if Docker is running
if ! docker info > /dev/null 2>&1; then
    echo "Docker is not running. Please start Docker and try again."
    exit 1
fi

echo "Docker is running"
echo ""

# Start services
echo "Starting Docker services (MySQL, MongoDB, Redis, Backend)..."
docker-compose up -d

echo ""
echo "Waiting for databases to be ready..."
sleep 10

# Check service health
echo ""
echo "Service Status:"
docker-compose ps

echo ""
echo "Setup Complete!"
echo ""
echo "==================================================="
echo "Access Points:"
echo "==================================================="
echo "API:            http://localhost:8000"
echo "Swagger Docs:   http://localhost:8000/docs"
echo "ReDoc:          http://localhost:8000/redoc"
echo "Health Check:   http://localhost:8000/health"
echo ""
echo "==================================================="
echo "Next Steps:"
echo "==================================================="
echo "1. Edit backend/.env and set secure passwords"
echo ""
echo "2. View logs:"
echo "   docker-compose logs -f backend"
echo ""
echo "3. Create test user via Swagger UI:"
echo "   http://localhost:8000/docs#/Authentication/register_register_api_v1_auth_register_post"
echo ""
echo "4. Run migrations (if needed):"
echo "   docker-compose exec backend alembic upgrade head"
echo ""
echo "==================================================="
