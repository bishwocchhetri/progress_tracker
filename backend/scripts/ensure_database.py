"""Create the target PostgreSQL database on first boot, if it is missing.

Some managed Postgres instances are shared between several small apps (each app
gets its own logical database inside one instance). This script runs before
Alembic in the container start command and creates the database named in
DATABASE_URL when it does not exist yet.

It is opt-in: set ENSURE_DATABASE=1 to enable it. If the maintenance connection
is not permitted (or the database already exists) it logs and exits 0 so the
normal Alembic startup errors surface unchanged.
"""

from __future__ import annotations

import os
import sys

import psycopg
from psycopg import sql
from sqlalchemy.engine import make_url


def main() -> int:
    if os.environ.get("ENSURE_DATABASE", "").strip().lower() not in {"1", "true", "yes"}:
        return 0

    raw_url = os.environ.get("DATABASE_URL", "").strip()
    if not raw_url:
        return 0

    url = make_url(raw_url)
    if not url.drivername.startswith("postgresql"):
        return 0

    target = url.database
    if not target or target in {"postgres", "template0", "template1"}:
        return 0

    # Connect to the always-present maintenance database with the same credentials.
    admin = url.set(drivername="postgresql", database="postgres")
    try:
        with psycopg.connect(
            admin.render_as_string(hide_password=False),
            autocommit=True,
            connect_timeout=15,
        ) as conn:
            exists = conn.execute("SELECT 1 FROM pg_database WHERE datname = %s", (target,)).fetchone()
            if exists:
                print(f"[ensure_database] database '{target}' already exists")
                return 0
            conn.execute(sql.SQL("CREATE DATABASE {}").format(sql.Identifier(target)))
            print(f"[ensure_database] created database '{target}'")
    except Exception as exc:  # noqa: BLE001 - never block startup on a best-effort helper
        print(f"[ensure_database] skipped ({type(exc).__name__}: {exc})", file=sys.stderr)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
