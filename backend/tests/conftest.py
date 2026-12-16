import os
from urllib.parse import urlparse

import pytest
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url

TEST_DATABASE_URL = os.environ.get(
    "TEST_DATABASE_URL", "postgresql+psycopg://postgres:postgres@localhost:5432/ppo_test"
)
os.environ["DATABASE_URL"] = TEST_DATABASE_URL

# Create a clean test database before the app engine is imported.
_url = make_url(TEST_DATABASE_URL)
_admin_url = _url.set(database="postgres")
_admin_engine = create_engine(_admin_url, isolation_level="AUTOCOMMIT")
with _admin_engine.connect() as conn:
    conn.execute(text(f'DROP DATABASE IF EXISTS "{_url.database}" WITH (FORCE)'))
    conn.execute(text(f'CREATE DATABASE "{_url.database}"'))
_admin_engine.dispose()

from app.db.base import Base  # noqa: E402
from app.db.session import engine  # noqa: E402
from app import models  # noqa: E402,F401
from app.main import app  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

Base.metadata.create_all(bind=engine)


@pytest.fixture(autouse=True)
def clean_database():
    yield
    with engine.begin() as conn:
        tables = [row[0] for row in conn.execute(text("SELECT tablename FROM pg_tables WHERE schemaname = 'public'"))]
        if tables:
            joined = ", ".join(f'"{t}"' for t in tables)
            conn.execute(text(f"TRUNCATE {joined} RESTART IDENTITY CASCADE"))


@pytest.fixture
def client():
    with TestClient(app) as test_client:
        yield test_client


def register(client: TestClient, email: str = "user@example.com", password: str = "password123", name: str = "Test User"):
    response = client.post("/api/auth/register", json={"email": email, "password": password, "full_name": name})
    assert response.status_code == 201, response.text
    data = response.json()
    return {"Authorization": f"Bearer {data['access_token']}"}, data["user"]


@pytest.fixture
def auth(client):
    headers, user = register(client)
    return headers, user
