import hashlib
import hmac
import secrets
from datetime import datetime, timezone
from typing import Any, Dict, Optional

from fastapi import HTTPException

from database import get_connection


def init_auth_tables() -> None:
    conn = get_connection()
    conn.executescript(
        """
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            email TEXT UNIQUE NOT NULL,
            name TEXT,
            role TEXT NOT NULL DEFAULT 'citizen',
            password_hash TEXT NOT NULL,
            salt TEXT NOT NULL,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS sessions (
            token TEXT PRIMARY KEY,
            user_id INTEGER NOT NULL,
            created_at TEXT NOT NULL,
            FOREIGN KEY(user_id) REFERENCES users(id)
        );
        """
    )
    conn.commit()
    conn.close()


def _hash_password(password: str, salt: str) -> str:
    return hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 120000).hex()


def register_user(email: str, password: str, name: str = "", role: str = "citizen", category: str = "Student") -> Dict[str, Any]:
    init_auth_tables()
    email_clean = email.strip().lower()
    if len(password) < 8:
        raise HTTPException(status_code=400, detail="Password must be at least 8 characters.")

    salt = secrets.token_hex(16)
    pw_hash = _hash_password(password, salt)
    now = datetime.now(timezone.utc).isoformat()

    conn = get_connection()
    existing = conn.execute("SELECT id FROM users WHERE email = ?", (email_clean,)).fetchone()
    if existing:
        conn.close()
        raise HTTPException(status_code=409, detail="An account with this email already exists.")

    cur = conn.execute(
        "INSERT INTO users (email, name, role, password_hash, salt, created_at) VALUES (?, ?, ?, ?, ?, ?)",
        (email_clean, name.strip(), role, pw_hash, salt, now),
    )
    user_id = cur.lastrowid
    token = secrets.token_urlsafe(32)
    conn.execute("INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)", (token, user_id, now))
    conn.commit()
    conn.close()

    return {
        "token": token,
        "user": {"id": user_id, "email": email_clean, "name": name.strip(), "role": role, "category": category},
    }


def login_user(email: str, password: str) -> Dict[str, Any]:
    init_auth_tables()
    email_clean = email.strip().lower()
    conn = get_connection()
    row = conn.execute("SELECT * FROM users WHERE email = ?", (email_clean,)).fetchone()
    if not row:
        conn.close()
        raise HTTPException(status_code=401, detail="Invalid email or password.")

    expected = _hash_password(password, row["salt"])
    if not hmac.compare_digest(expected, row["password_hash"]):
        conn.close()
        raise HTTPException(status_code=401, detail="Invalid email or password.")

    token = secrets.token_urlsafe(32)
    now = datetime.now(timezone.utc).isoformat()
    conn.execute("INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)", (token, row["id"], now))
    conn.commit()
    conn.close()

    return {
        "token": token,
        "user": {"id": row["id"], "email": row["email"], "name": row["name"], "role": row["role"]},
    }


def get_user_by_token(token: Optional[str]) -> Optional[Dict[str, Any]]:
    if not token:
        return None
    init_auth_tables()
    conn = get_connection()
    row = conn.execute(
        """
        SELECT u.id, u.email, u.name, u.role
        FROM sessions s
        JOIN users u ON s.user_id = u.id
        WHERE s.token = ?
        """,
        (token,),
    ).fetchone()
    conn.close()
    return dict(row) if row else None


def logout_token(token: str) -> None:
    init_auth_tables()
    conn = get_connection()
    conn.execute("DELETE FROM sessions WHERE token = ?", (token,))
    conn.commit()
    conn.close()
