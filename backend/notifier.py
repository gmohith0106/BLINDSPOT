import json
import os
import smtplib
from datetime import datetime, timezone
from email.message import EmailMessage
from typing import Any, Dict, List

from database import get_connection
from recommender import recommend_schemes


def init_notification_tables() -> None:
    conn = get_connection()
    conn.executescript(
        """
        CREATE TABLE IF NOT EXISTS user_profiles (
            user_email TEXT PRIMARY KEY,
            category TEXT NOT NULL,
            profile_json TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS scheme_updates (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            scheme_id TEXT NOT NULL,
            name TEXT NOT NULL,
            category TEXT NOT NULL,
            summary TEXT NOT NULL,
            official_url TEXT NOT NULL,
            verified INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS notification_preferences (
            user_email TEXT PRIMARY KEY,
            email_enabled INTEGER NOT NULL DEFAULT 1,
            categories_json TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS notification_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_email TEXT NOT NULL,
            scheme_id TEXT NOT NULL,
            scheme_name TEXT NOT NULL,
            status TEXT NOT NULL,
            reason TEXT NOT NULL,
            created_at TEXT NOT NULL,
            UNIQUE(user_email, scheme_id)
        );
        """
    )
    conn.commit()
    conn.close()


def _send_smtp_email(to_email: str, subject: str, body: str) -> str:
    host = os.environ.get("SMTP_HOST", "").strip()
    user = os.environ.get("SMTP_USER", "").strip()
    password = os.environ.get("SMTP_PASS", "").strip()
    if not (host and user and password):
        return "queued_local_log"

    try:
        msg = EmailMessage()
        msg["Subject"] = subject
        msg["From"] = user
        msg["To"] = to_email
        msg.set_content(body)
        with smtplib.SMTP_SSL(host, 465, timeout=10) as smtp:
            smtp.login(user, password)
            smtp.send_message(msg)
        return "sent"
    except Exception:
        return "failed_retry_queued"


def dispatch_scheme_alerts(scheme: Dict[str, Any]) -> Dict[str, Any]:
    """
    When a new verified scheme is published, match against registered user profiles,
    check opt-in preferences, prevent duplicates, and send/log email alerts.
    """
    init_notification_tables()
    conn = get_connection()
    profiles = conn.execute("SELECT * FROM user_profiles").fetchall()
    now = datetime.now(timezone.utc).isoformat()
    sent_count = 0
    skipped_duplicate = 0

    for p_row in profiles:
        email = p_row["user_email"]
        cat = p_row["category"]
        profile = json.loads(p_row["profile_json"])

        pref = conn.execute("SELECT * FROM notification_preferences WHERE user_email = ?", (email,)).fetchone()
        if pref and pref["email_enabled"] == 0:
            continue

        matches = recommend_schemes(cat, profile, extra_schemes=[scheme])
        matched_this = [m for m in matches if m["scheme_id"] == scheme["id"] and m["eligibility_status"] != "Not Matching"]
        if not matched_this:
            continue

        existing = conn.execute(
            "SELECT id FROM notification_logs WHERE user_email = ? AND scheme_id = ?",
            (email, scheme["id"]),
        ).fetchone()
        if existing:
            skipped_duplicate += 1
            continue

        subject = f"BLINDSPOT Alert: {scheme['name']} may be relevant to you"
        body = (
            f"Hello,\n\nA newly verified government scheme has been added to BLINDSPOT:\n"
            f"Scheme: {scheme['name']}\nCategory: {scheme['category']}\n"
            f"Official URL: {scheme.get('official_url', 'https://www.myscheme.gov.in/')}\n\n"
            "This is an informational recommendation, not an approval or guarantee of eligibility.\n"
            "BLINDSPOT — Finding the people welfare systems fail to reach."
        )
        status = _send_smtp_email(email, subject, body)
        conn.execute(
            """
            INSERT INTO notification_logs (user_email, scheme_id, scheme_name, status, reason, created_at)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (email, scheme["id"], scheme["name"], status, f"Matched {cat} profile", now),
        )
        sent_count += 1

    conn.commit()
    conn.close()
    return {"alerts_dispatched": sent_count, "duplicates_prevented": skipped_duplicate}
