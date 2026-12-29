-- Run this in your Supabase SQL Editor to create the BLINDSPOT tables.

CREATE TABLE IF NOT EXISTS schemes (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    summary TEXT NOT NULL,
    source TEXT NOT NULL,
    effective_date TEXT NOT NULL,
    required_documents JSONB NOT NULL,
    rules_json JSONB NOT NULL
);

CREATE TABLE IF NOT EXISTS applications (
    ref_id TEXT PRIMARY KEY,
    scheme_id TEXT NOT NULL,
    applicant_name TEXT NOT NULL,
    dob TEXT,
    state TEXT NOT NULL,
    district TEXT NOT NULL,
    annual_income DOUBLE PRECISION,
    land_area_acres DOUBLE PRECISION,
    status TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS documents (
    id BIGSERIAL PRIMARY KEY,
    app_ref_id TEXT NOT NULL,
    filename TEXT NOT NULL,
    file_type TEXT NOT NULL,
    extracted_text TEXT NOT NULL,
    extracted_fields_json JSONB NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS reports (
    ref_id TEXT PRIMARY KEY,
    scheme_id TEXT NOT NULL,
    status TEXT NOT NULL,
    issues_json JSONB NOT NULL,
    missing_documents_json JSONB NOT NULL,
    conflicting_info_json JSONB NOT NULL,
    confidence_note TEXT NOT NULL,
    verification_steps_json JSONB NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS synthetic_runs (
    id BIGSERIAL PRIMARY KEY,
    total_records INTEGER NOT NULL,
    planted_errors INTEGER NOT NULL,
    detected_issues INTEGER NOT NULL,
    precision_score DOUBLE PRECISION NOT NULL,
    recall_score DOUBLE PRECISION NOT NULL,
    false_positive_rate DOUBLE PRECISION NOT NULL,
    category_breakdown_json JSONB NOT NULL,
    trend_json JSONB NOT NULL,
    records_sample_json JSONB NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);
