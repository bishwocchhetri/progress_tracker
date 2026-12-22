"""Create the target PostgreSQL database on first boot, if it is missing.

Some managed Postgres instances are shared between several small apps (each app
gets its own logical database inside one instance). This script runs before
Alembic in the container start command and creates the database named in
DATABASE_URL when it does not exist yet.

It is opt-in: set ENSURE_DATABASE=1 to enable it. Set DATABASE_ADMIN_DB when the
primary database of the instance is known (any database the role can connect to
works, because CREATE DATABASE runs from an ordinary connection). If no
maintenance connection is permitted it logs and exits 0 so the normal Alembic
startup errors surface unchanged.
"""

from __future__ import annotations

import os
import sys

import psycopg
from psycopg import sql
from sqlalchemy.engine import make_url

MAINTENANCE_DATABASES = ("postgres", "template1")


def _admin_database_names(target: str) -> list[str]:
    names: list[str] = []
    configured = os.environ.get("DATABASE_ADMIN_DB", "").strip()
    if configured:
        names.append(configured)
    names.extend(name for name in MAINTENANCE_DATABASES if name not in names and name != target)
    return names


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

    errors: list[str] = []
    for admin_db in _admin_database_names(target):
        admin = url.set(drivername="postgresql", database=admin_db)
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
                print(f"[ensure_database] created database '{target}' via '{admin_db}'")
                return 0
        except Exception as exc:  # noqa: BLE001 - never block startup on a best-effort helper
            errors.append(f"{admin_db}: {type(exc).__name__}: {exc}")

    print("[ensure_database] skipped (" + " | ".join(errors) + ")", file=sys.stderr)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
