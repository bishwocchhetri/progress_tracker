# Single-container build: React frontend is built and served by FastAPI at the same origin.
FROM node:22-alpine AS frontend-build

WORKDIR /src/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    ENVIRONMENT=production

WORKDIR /app

COPY backend/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt

COPY backend/alembic.ini ./
COPY backend/alembic ./alembic
COPY backend/app ./app
COPY backend/scripts ./scripts

# app/main.py looks for frontend/dist two levels above backend/app.
COPY --from=frontend-build /src/frontend/dist /frontend/dist

EXPOSE 8000

# Optionally create the target database (ENSURE_DATABASE=1), apply migrations, then start the API
# on the port provided by the platform (Render sets $PORT).
CMD ["sh", "-c", "python scripts/ensure_database.py && alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
