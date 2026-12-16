"""Start a local PostgreSQL server with pgserver for development and tests.

Usage: python scripts/run_local_pg.py
It prints the connection URI and keeps running until stopped.
"""
import pathlib
import time

import pgserver

DATA_DIR = pathlib.Path(__file__).resolve().parent.parent / ".pgdata"
URI_FILE = pathlib.Path(__file__).resolve().parent.parent / ".pg_uri"

server = pgserver.get_server(DATA_DIR, cleanup_mode=None)
uri = server.get_uri()
URI_FILE.write_text(uri)
print(f"PostgreSQL ready: {uri}", flush=True)
while True:
    time.sleep(3600)
