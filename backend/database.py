import json
import os
import sqlite3
from pathlib import Path

DB_PATH = os.environ.get("DATABASE_PATH", str(Path(__file__).parent / "blindspot.db"))


def get_connection() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    conn = get_connection()
    cur = conn.cursor()

    cur.executescript(
        """
        CREATE TABLE IF NOT EXISTS schemes (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            category TEXT NOT NULL,
            summary TEXT NOT NULL,
            source TEXT NOT NULL,
            effective_date TEXT NOT NULL,
            required_documents TEXT NOT NULL,
            rules_json TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS applications (
            ref_id TEXT PRIMARY KEY,
            scheme_id TEXT NOT NULL,
            applicant_name TEXT NOT NULL,
            dob TEXT,
            state TEXT NOT NULL,
            district TEXT NOT NULL,
            annual_income REAL,
            land_area_acres REAL,
            status TEXT NOT NULL,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS documents (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            app_ref_id TEXT NOT NULL,
            filename TEXT NOT NULL,
            file_type TEXT NOT NULL,
            extracted_text TEXT NOT NULL,
            extracted_fields_json TEXT NOT NULL,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS reports (
            ref_id TEXT PRIMARY KEY,
            scheme_id TEXT NOT NULL,
            status TEXT NOT NULL,
            issues_json TEXT NOT NULL,
            missing_documents_json TEXT NOT NULL,
            conflicting_info_json TEXT NOT NULL,
            confidence_note TEXT NOT NULL,
            verification_steps_json TEXT NOT NULL,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS synthetic_runs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            total_records INTEGER NOT NULL,
            planted_errors INTEGER NOT NULL,
            detected_issues INTEGER NOT NULL,
            precision_score REAL NOT NULL,
            recall_score REAL NOT NULL,
            false_positive_rate REAL NOT NULL,
            category_breakdown_json TEXT NOT NULL,
            trend_json TEXT NOT NULL,
            records_sample_json TEXT NOT NULL,
            created_at TEXT NOT NULL
        );
        """
    )
    conn.commit()
    seed_schemes(conn)
    conn.close()


SAMPLE_SCHEMES = [
    {
        "id": "pm-kisan-sample",
        "name": "PM-KISAN",
        "category": "Farmer Income Support",
        "summary": "Income support programme for small and marginal landholding farmer families.",
        "source": "Official Farmer Support Guidelines",
        "effective_date": "2026-01-01",
        "required_documents": ["Identity Proof", "Land Record (RoR / Khata)", "Income Declaration"],
        "rules": {
            "max_land_acres": 5.0,
            "min_land_acres": 0.1,
            "max_annual_income": 250000,
            "require_land_record_match": True,
            "require_name_match": True,
        },
    },
    {
        "id": "national-scholarship-sample",
        "name": "National Scholarship (Sample)",
        "category": "Student Education",
        "summary": "Synthetic sample scholarship for students from low-income households.",
        "source": "Synthetic Demo Configuration",
        "effective_date": "2026-01-01",
        "required_documents": ["Identity Proof", "Income Certificate", "Institution Bonafide"],
        "rules": {
            "max_annual_income": 200000,
            "require_name_match": True,
        },
    },
    {
        "id": "old-age-pension-sample",
        "name": "Old Age Pension (Sample)",
        "category": "Social Security",
        "summary": "Synthetic sample monthly pension for senior citizens.",
        "source": "Synthetic Demo Configuration",
        "effective_date": "2026-01-01",
        "required_documents": ["Identity Proof", "Age Proof", "Income Certificate"],
        "rules": {
            "min_age": 60,
            "max_annual_income": 150000,
            "require_name_match": True,
        },
    },
    {
        "id": "ration-card-sample",
        "name": "Ration Card (Sample)",
        "category": "Food Security",
        "summary": "Synthetic sample household food security entitlement.",
        "source": "Synthetic Demo Configuration",
        "effective_date": "2026-01-01",
        "required_documents": ["Identity Proof", "Address Proof", "Income Certificate"],
        "rules": {
            "max_annual_income": 180000,
            "require_name_match": True,
        },
    },
    {
        "id": "housing-scheme-sample",
        "name": "Housing Scheme (Sample)",
        "category": "Affordable Housing",
        "summary": "Synthetic sample housing assistance for eligible families.",
        "source": "Synthetic Demo Configuration",
        "effective_date": "2026-01-01",
        "required_documents": ["Identity Proof", "Income Certificate", "Land/Plot Document"],
        "rules": {
            "max_annual_income": 300000,
            "require_name_match": True,
        },
    },
    {
        "id": "ayushman-bharat-sample",
        "name": "Ayushman Bharat (Sample)",
        "category": "Health Insurance",
        "summary": "Synthetic sample health coverage for vulnerable households.",
        "source": "Synthetic Demo Configuration",
        "effective_date": "2026-01-01",
        "required_documents": ["Identity Proof", "Household Registry"],
        "rules": {
            "max_annual_income": 250000,
            "require_name_match": True,
        },
    },
]


def seed_schemes(conn: sqlite3.Connection) -> None:
    cur = conn.cursor()
    for s in SAMPLE_SCHEMES:
        cur.execute(
            """
            INSERT OR REPLACE INTO schemes
            (id, name, category, summary, source, effective_date, required_documents, rules_json)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                s["id"],
                s["name"],
                s["category"],
                s["summary"],
                s["source"],
                s["effective_date"],
                json.dumps(s["required_documents"]),
                json.dumps(s["rules"]),
            ),
        )
    conn.commit()
