"""Tiny SQLite helper for AirShare. A new connection per call keeps it thread-safe and simple."""
import os
import sqlite3
from contextlib import closing

DB_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "airshare.db")

SCHEMA = """
CREATE TABLE IF NOT EXISTS devices (
    id         TEXT PRIMARY KEY,
    user       TEXT NOT NULL,
    name       TEXT NOT NULL,
    type       TEXT NOT NULL,
    avatar     INTEGER NOT NULL DEFAULT 0,
    ip         TEXT,
    is_host    INTEGER NOT NULL DEFAULT 0,
    online     INTEGER NOT NULL DEFAULT 0,
    first_seen TEXT NOT NULL,
    last_seen  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS transfers (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    stored_name   TEXT,
    original_name TEXT NOT NULL,
    size          INTEGER NOT NULL DEFAULT 0,
    sender_id     TEXT NOT NULL REFERENCES devices(id),
    recipient_id  TEXT REFERENCES devices(id),   -- NULL means "everyone"
    status        TEXT NOT NULL DEFAULT 'ok',    -- 'ok' or 'failed'
    reason        TEXT,
    deleted       INTEGER NOT NULL DEFAULT 0,
    created       TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS messages (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    kind         TEXT NOT NULL,                  -- 'group' or 'private'
    sender_id    TEXT NOT NULL REFERENCES devices(id),
    recipient_id TEXT REFERENCES devices(id),
    text         TEXT NOT NULL DEFAULT '',
    file_id      INTEGER REFERENCES transfers(id),
    created      TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_messages_kind ON messages(kind, id);
CREATE INDEX IF NOT EXISTS idx_transfers_sender ON transfers(sender_id, id);
"""


def _connect():
    conn = sqlite3.connect(DB_PATH, timeout=10)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def init_db():
    with closing(_connect()) as conn:
        conn.executescript(SCHEMA)
        # Nobody is connected right after the server starts.
        conn.execute("UPDATE devices SET online = 0")
        conn.commit()


def query(sql, args=()):
    """Return all rows as a list of sqlite3.Row."""
    with closing(_connect()) as conn:
        return conn.execute(sql, args).fetchall()


def one(sql, args=()):
    """Return the first row, or None."""
    rows = query(sql, args)
    return rows[0] if rows else None


def run(sql, args=()):
    """Run INSERT / UPDATE / DELETE. Returns the new row id for inserts."""
    with closing(_connect()) as conn:
        cur = conn.execute(sql, args)
        conn.commit()
        return cur.lastrowid
