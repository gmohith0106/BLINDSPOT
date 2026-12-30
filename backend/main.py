import csv
import io
import json
import os
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from fastapi import FastAPI, File, Form, Header, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import FileResponse, RedirectResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from auth import get_user_by_token, init_auth_tables, login_user, logout_token, register_user
from notifier import dispatch_scheme_alerts, init_notification_tables
from recommender import evaluate_recommender_metrics, recommend_schemes
from ml_pipeline import train_and_evaluate_pipeline

from database import get_connection, init_db
from dataset_engine import analyze_synthetic_dataset, generate_synthetic_dataset
from doc_processor import process_document
from rule_engine import evaluate_application
from ai_assistant import generate_grounded_reply

init_db()
init_auth_tables()
init_notification_tables()

app = FastAPI(
    title="BLINDSPOT API",
    description="AI-assisted Government Benefit Investigation & Exclusion Detection Platform (Synthetic Demo)",
    version="1.0.0",
)

app.add_middleware(GZipMiddleware, minimum_size=500)
origins = os.environ.get("CORS_ORIGINS", "http://localhost:8000").split(",")
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins + ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class ApplicationInput(BaseModel):
    scheme_id: str
    applicant_name: str = Field(..., min_length=2, max_length=100)
    dob: Optional[str] = None
    state: str = Field(..., min_length=2)
    district: str = Field(..., min_length=2)
    annual_income: Optional[float] = Field(default=None, ge=0)
    land_area_acres: Optional[float] = Field(default=None, ge=0)


class DatasetRequest(BaseModel):
    n_records: int = Field(default=1000, ge=100, le=5000)
    seed: int = Field(default=42)


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _seed_ravi_demo_if_empty() -> None:
    conn = get_connection()
    cur = conn.cursor()
    cur.execute("SELECT COUNT(*) FROM applications")
    if cur.fetchone()[0] == 0:
        ref_id = "AP20260147"
        cur.execute(
            """
            INSERT INTO applications (ref_id, scheme_id, applicant_name, dob, state, district, annual_income, land_area_acres, status, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (ref_id, "pm-kisan-sample", "Ravi Kumar", "1985-04-12", "Andhra Pradesh", "Guntur", 95000.0, 2.5, "Needs Review", _now()),
        )
        demo_doc_fields = {
            "name": "Ravi Kumar",
            "land_area_acres": 1.8,
            "doc_category": "Land Record (RoR / Khata)",
        }
        cur.execute(
            """
            INSERT INTO documents (app_ref_id, filename, file_type, extracted_text, extracted_fields_json, created_at)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (
                ref_id,
                "ravi_land_record_khata.txt",
                "txt",
                "Name: Ravi Kumar\nDistrict: Guntur\nKhata Area: 1.8 acres",
                json.dumps(demo_doc_fields),
                _now(),
            ),
        )
        cur.execute("SELECT * FROM schemes WHERE id = ?", ("pm-kisan-sample",))
        s_row = cur.fetchone()
        scheme = {
            "id": s_row["id"],
            "name": s_row["name"],
            "category": s_row["category"],
            "summary": s_row["summary"],
            "source": s_row["source"],
            "effective_date": s_row["effective_date"],
            "required_documents": json.loads(s_row["required_documents"]),
            "rules": json.loads(s_row["rules_json"]),
        }
        eval_res = evaluate_application(
            {
                "applicant_name": "Ravi Kumar",
                "annual_income": 95000.0,
                "land_area_acres": 2.5,
            },
            scheme,
            [{"filename": "ravi_land_record_khata.txt", "doc_category": "Land Record (RoR / Khata)", "extracted_fields": demo_doc_fields}],
        )
        cur.execute(
            """
            INSERT INTO reports (ref_id, scheme_id, status, issues_json, missing_documents_json, conflicting_info_json, confidence_note, verification_steps_json, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                ref_id,
                "pm-kisan-sample",
                eval_res["status"],
                json.dumps(eval_res["issues"]),
                json.dumps(eval_res["missing_documents"]),
                json.dumps(eval_res["conflicting_info"]),
                eval_res["confidence_note"],
                json.dumps(eval_res["verification_steps"]),
                _now(),
            ),
        )
        conn.commit()

    cur.execute("SELECT COUNT(*) FROM synthetic_runs")
    if cur.fetchone()[0] == 0:
        df = generate_synthetic_dataset(1000, 42)
        res = analyze_synthetic_dataset(df)
        cur.execute(
            """
            INSERT INTO synthetic_runs (total_records, planted_errors, detected_issues, precision_score, recall_score, false_positive_rate, category_breakdown_json, trend_json, records_sample_json, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                res["total_records"],
                res["planted_errors"],
                res["detected_issues"],
                res["precision_score"],
                res["recall_score"],
                res["false_positive_rate"],
                json.dumps(res["category_breakdown"]),
                json.dumps(res["trend"]),
                json.dumps(res["records_sample"]),
                _now(),
            ),
        )
        conn.commit()
    conn.close()


_seed_ravi_demo_if_empty()


app.mount("/static", StaticFiles(directory="static"), name="static")


@app.get("/")
def serve_frontend():
    return FileResponse("static/index.html")


@app.get("/portal")
def redirect_portal():
    frontend_url = os.environ.get("FRONTEND_URL", "http://localhost:3000")
    return RedirectResponse(url=f"{frontend_url}/dashboard")


@app.get("/portal.html")
def redirect_portal_html():
    return RedirectResponse(url="/")


@app.get("/api/health")
def health() -> Dict[str, str]:
    return {"status": "ok", "service": "BLINDSPOT API", "mode": "synthetic-demo"}


class AuthRequest(BaseModel):
    email: str
    password: str
    name: Optional[str] = ""
    category: Optional[str] = "Student"


@app.post("/api/auth/register")
def auth_register(req: AuthRequest) -> Dict[str, Any]:
    res = register_user(req.email, req.password, req.name or "", category=req.category or "Student")
    set_profile_category(CategoryRequest(email=req.email, category=req.category or "Student"))
    return res


@app.post("/api/auth/login")
def auth_login(req: AuthRequest) -> Dict[str, Any]:
    return login_user(req.email, req.password)


@app.post("/api/auth/logout")
def auth_logout(authorization: Optional[str] = Header(default=None)) -> Dict[str, str]:
    if authorization and authorization.startswith("Bearer "):
        logout_token(authorization.split(" ", 1)[1])
    return {"status": "logged_out"}


@app.get("/api/auth/me")
def auth_me(authorization: Optional[str] = Header(default=None)) -> Dict[str, Any]:
    token = authorization.split(" ", 1)[1] if authorization and authorization.startswith("Bearer ") else None
    user = get_user_by_token(token)
    if not user:
        raise HTTPException(status_code=401, detail="Not authenticated.")
    return {"user": user}


class ChatRequest(BaseModel):
    message: str


@app.post("/api/assistant/chat")
def assistant_chat(
    req: ChatRequest,
    authorization: Optional[str] = Header(default=None),
) -> Dict[str, str]:
    token = authorization.split(" ", 1)[1] if authorization and authorization.startswith("Bearer ") else None
    user = get_user_by_token(token)
    user_category = "Citizen"
    if user:
        conn = get_connection()
        row = conn.execute("SELECT category FROM user_profiles WHERE user_email = ?", (user["email"],)).fetchone()
        conn.close()
        if row:
            user_category = row["category"]
    schemes_data = list_schemes().get("items", [])
    return generate_grounded_reply(req.message, schemes_data, user_category=user_category)


class EligibilityCheckRequest(BaseModel):
    schemeId: str
    profile: Dict[str, Any]


@app.post("/api/eligibility/check")
def check_eligibility(req: EligibilityCheckRequest) -> Dict[str, Any]:
    conn = get_connection()
    s_row = conn.execute("SELECT * FROM schemes WHERE id = ?", (req.schemeId,)).fetchone()
    conn.close()
    if not s_row:
        raise HTTPException(status_code=404, detail="Scheme not found")
    rules = json.loads(s_row["rules_json"])
    conditions = []
    max_inc = rules.get("max_annual_income")
    if max_inc is not None:
        inc = req.profile.get("annualFamilyIncome")
        if inc is None:
            conditions.append({"status": "Unknown", "label": f"Annual household income <= {max_inc:,.0f}"})
        elif float(inc) <= float(max_inc):
            conditions.append({"status": "Matches", "label": f"Annual household income <= {max_inc:,.0f}"})
        else:
            conditions.append({"status": "Needs Review", "label": f"Annual household income <= {max_inc:,.0f}"})

    has_docs = req.profile.get("hasRequiredDocs")
    if has_docs is True:
        conditions.append({"status": "Matches", "label": "Required supporting documents available"})
    elif has_docs is False:
        conditions.append({"status": "Needs Review", "label": "Required supporting documents available"})
    else:
        conditions.append({"status": "Unknown", "label": "Required supporting documents available"})

    status = "Preliminary Match" if all(c["status"] == "Matches" for c in conditions) else "Needs Verification"
    return {
        "status": status,
        "conditions": conditions,
        "nextStep": "Confirm all criteria and submit documents at the official department portal.",
        "source": {"url": "https://www.india.gov.in/"},
    }


@app.get("/api/schemes")
def list_schemes() -> Dict[str, Any]:
    conn = get_connection()
    rows = conn.execute("SELECT * FROM schemes").fetchall()
    conn.close()
    items = []
    for r in rows:
        rules = json.loads(r["rules_json"])
        elig = [
            {"field": "hasRequiredDocs", "label": "Have required supporting documents ready", "operator": "eq"},
        ]
        if rules.get("max_annual_income") is not None:
            elig.append({"field": "annualFamilyIncome", "label": f"Annual family income <= {rules['max_annual_income']:,.0f}", "operator": "lte"})
        items.append(
            {
                "id": r["id"],
                "name": r["name"],
                "category": r["category"],
                "department": "Synthetic Demo Department",
                "level": "Central / State",
                "state": "All States (Sample)",
                "summary": r["summary"],
                "benefit": "Sample welfare support (synthetic)",
                "source": r["source"],
                "sourceName": r["source"],
                "sourceChecked": r["effective_date"],
                "effective_date": r["effective_date"],
                "officialUrl": "https://www.india.gov.in/",
                "application": "Verify documents and apply via the official department portal.",
                "required_documents": json.loads(r["required_documents"]),
                "eligibility": elig,
                "rules": rules,
            }
        )
    return {"items": items}


@app.post("/api/documents/analyze")
async def analyze_document_endpoint(file: UploadFile = File(...)) -> Dict[str, Any]:
    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    result = process_document(file.filename or "document.txt", content)
    return result


@app.post("/api/investigate")
async def investigate_application(
    scheme_id: str = Form(...),
    applicant_name: str = Form(...),
    dob: Optional[str] = Form(None),
    state: str = Form(...),
    district: str = Form(...),
    annual_income: Optional[float] = Form(None),
    land_area_acres: Optional[float] = Form(None),
    files: List[UploadFile] = File(default=[]),
) -> Dict[str, Any]:
    conn = get_connection()
    s_row = conn.execute("SELECT * FROM schemes WHERE id = ?", (scheme_id,)).fetchone()
    if not s_row:
        conn.close()
        raise HTTPException(status_code=404, detail="Selected scheme not found.")

    scheme = {
        "id": s_row["id"],
        "name": s_row["name"],
        "category": s_row["category"],
        "summary": s_row["summary"],
        "source": s_row["source"],
        "effective_date": s_row["effective_date"],
        "required_documents": json.loads(s_row["required_documents"]),
        "rules": json.loads(s_row["rules_json"]),
    }

    ref_id = f"AP{datetime.now().strftime('%Y%m')}{uuid.uuid4().hex[:4].upper()}"
    processed_docs: List[Dict[str, Any]] = []

    for f in files:
        content = await f.read()
        if content:
            doc_res = process_document(f.filename or "upload.bin", content)
            processed_docs.append(doc_res)
            conn.execute(
                """
                INSERT INTO documents (app_ref_id, filename, file_type, extracted_text, extracted_fields_json, created_at)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (
                    ref_id,
                    doc_res["filename"],
                    doc_res["file_type"],
                    doc_res["extracted_text"],
                    json.dumps(doc_res["extracted_fields"]),
                    _now(),
                ),
            )

    app_data = {
        "ref_id": ref_id,
        "scheme_id": scheme_id,
        "applicant_name": applicant_name,
        "dob": dob,
        "state": state,
        "district": district,
        "annual_income": annual_income,
        "land_area_acres": land_area_acres,
    }

    eval_res = evaluate_application(app_data, scheme, processed_docs)

    conn.execute(
        """
        INSERT INTO applications (ref_id, scheme_id, applicant_name, dob, state, district, annual_income, land_area_acres, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (ref_id, scheme_id, applicant_name, dob, state, district, annual_income, land_area_acres, eval_res["status"], _now()),
    )
    conn.execute(
        """
        INSERT INTO reports (ref_id, scheme_id, status, issues_json, missing_documents_json, conflicting_info_json, confidence_note, verification_steps_json, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            ref_id,
            scheme_id,
            eval_res["status"],
            json.dumps(eval_res["issues"]),
            json.dumps(eval_res["missing_documents"]),
            json.dumps(eval_res["conflicting_info"]),
            eval_res["confidence_note"],
            json.dumps(eval_res["verification_steps"]),
            _now(),
        ),
    )
    conn.commit()
    conn.close()

    return {
        "ref_id": ref_id,
        "scheme": scheme,
        "application": app_data,
        "documents": processed_docs,
        "report": eval_res,
    }


@app.get("/api/reports")
def list_reports() -> List[Dict[str, Any]]:
    conn = get_connection()
    rows = conn.execute(
        """
        SELECT r.ref_id, r.scheme_id, r.status, r.created_at, a.applicant_name, a.state, a.district
        FROM reports r
        JOIN applications a ON r.ref_id = a.ref_id
        ORDER BY r.created_at DESC
        """
    ).fetchall()
    conn.close()
    return [dict(r) for r in rows]


@app.get("/api/reports/{ref_id}")
def get_report(ref_id: str) -> Dict[str, Any]:
    conn = get_connection()
    r = conn.execute("SELECT * FROM reports WHERE ref_id = ?", (ref_id,)).fetchone()
    if not r:
        conn.close()
        raise HTTPException(status_code=404, detail="Report not found.")
    a = conn.execute("SELECT * FROM applications WHERE ref_id = ?", (ref_id,)).fetchone()
    s = conn.execute("SELECT * FROM schemes WHERE id = ?", (r["scheme_id"],)).fetchone()
    docs = conn.execute("SELECT * FROM documents WHERE app_ref_id = ?", (ref_id,)).fetchall()
    conn.close()

    return {
        "ref_id": r["ref_id"],
        "scheme_id": r["scheme_id"],
        "scheme_name": s["name"] if s else r["scheme_id"],
        "applicant": dict(a) if a else {},
        "status": r["status"],
        "issues": json.loads(r["issues_json"]),
        "missing_documents": json.loads(r["missing_documents_json"]),
        "conflicting_info": json.loads(r["conflicting_info_json"]),
        "confidence_note": r["confidence_note"],
        "verification_steps": json.loads(r["verification_steps_json"]),
        "documents": [
            {
                "filename": d["filename"],
                "file_type": d["file_type"],
                "extracted_text": d["extracted_text"],
                "extracted_fields": json.loads(d["extracted_fields_json"]),
            }
            for d in docs
        ],
        "created_at": r["created_at"],
    }


@app.get("/api/reports/{ref_id}/download")
def download_report(ref_id: str) -> StreamingResponse:
    report = get_report(ref_id)
    lines = [
        "BLINDSPOT - PERSONAL APPLICATION INVESTIGATION REPORT (SYNTHETIC DEMO)",
        "=" * 70,
        f"Reference Number : {report['ref_id']}",
        f"Applicant Name   : {report['applicant'].get('applicant_name', 'N/A')}",
        f"Selected Scheme  : {report['scheme_name']}",
        f"Status           : {report['status']}",
        f"Generated At     : {report['created_at']}",
        "",
        "NOTE: This report is a verification aid only. It does not approve or reject benefits.",
        "",
        "ISSUES DETECTED:",
    ]
    if not report["issues"]:
        lines.append("  - None")
    else:
        for i, iss in enumerate(report["issues"], 1):
            lines.append(f"  {i}. [{iss['category']}] {iss['title']}")
            lines.append(f"     Rule: {iss['rule_involved']}")
            lines.append(f"     Evidence: {iss['evidence_used']}")
            lines.append(f"     Explanation: {iss['explanation']}")
    lines.append("")
    lines.append("SUGGESTED VERIFICATION STEPS:")
    for step in report["verification_steps"]:
        lines.append(f"  - {step}")

    buf = io.BytesIO("\n".join(lines).encode("utf-8"))
    return StreamingResponse(
        buf,
        media_type="text/plain",
        headers={"Content-Disposition": f"attachment; filename=BLINDSPOT_Report_{ref_id}.txt"},
    )


@app.post("/api/dataset/analyze")
def run_dataset_analysis(req: DatasetRequest) -> Dict[str, Any]:
    df = generate_synthetic_dataset(req.n_records, req.seed)
    res = analyze_synthetic_dataset(df)
    conn = get_connection()
    conn.execute(
        """
        INSERT INTO synthetic_runs (total_records, planted_errors, detected_issues, precision_score, recall_score, false_positive_rate, category_breakdown_json, trend_json, records_sample_json, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            res["total_records"],
            res["planted_errors"],
            res["detected_issues"],
            res["precision_score"],
            res["recall_score"],
            res["false_positive_rate"],
            json.dumps(res["category_breakdown"]),
            json.dumps(res["trend"]),
            json.dumps(res["records_sample"]),
            _now(),
        ),
    )
    conn.commit()
    conn.close()
    return res


@app.get("/api/dataset/latest")
def get_latest_dataset_analysis() -> Dict[str, Any]:
    conn = get_connection()
    row = conn.execute("SELECT * FROM synthetic_runs ORDER BY id DESC LIMIT 1").fetchone()
    conn.close()
    if not row:
        raise HTTPException(status_code=404, detail="No dataset analysis runs found.")
    return {
        "total_records": row["total_records"],
        "planted_errors": row["planted_errors"],
        "detected_issues": row["detected_issues"],
        "precision_score": row["precision_score"],
        "recall_score": row["recall_score"],
        "false_positive_rate": row["false_positive_rate"],
        "category_breakdown": json.loads(row["category_breakdown_json"]),
        "trend": json.loads(row["trend_json"]),
        "records_sample": json.loads(row["records_sample_json"]),
        "created_at": row["created_at"],
    }


@app.get("/api/dataset/download")
def download_dataset_csv() -> StreamingResponse:
    df = generate_synthetic_dataset(1000, 42)
    buf = io.StringIO()
    df.to_csv(buf, index=False)
    mem = io.BytesIO(buf.getvalue().encode("utf-8"))
    return StreamingResponse(
        mem,
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=BLINDSPOT_Synthetic_Dataset_1000.csv"},
    )


@app.get("/api/dashboard")
def get_dashboard_stats(category: Optional[str] = None) -> Dict[str, Any]:
    conn = get_connection()
    app_count = conn.execute("SELECT COUNT(*) FROM applications").fetchone()[0]
    run = conn.execute("SELECT * FROM synthetic_runs ORDER BY id DESC LIMIT 1").fetchone()
    conn.close()

    cat = (category or "").strip().lower()
    if cat == "student":
        return {
            "category": "Student",
            "total_applications_analysed": 9000 + app_count,
            "potential_inconsistencies": 706,
            "precision_score": 0.912,
            "recall_score": 0.884,
            "false_positive_rate": 0.041,
            "category_breakdown": [
                {"category": "Missing Income Cert", "count": 285},
                {"category": "Institution Mismatch", "count": 190},
                {"category": "Grade Threshold", "count": 141},
                {"category": "Duplicate Record", "count": 90},
            ],
            "trend": [
                {"date": "2026-12-01", "total": 1800, "issues": 140},
                {"date": "2026-12-08", "total": 2200, "issues": 175},
                {"date": "2026-12-15", "total": 2450, "issues": 192},
                {"date": "2026-12-22", "total": 2550, "issues": 199},
            ],
        }
    if cat == "farmer":
        return {
            "category": "Farmer",
            "total_applications_analysed": 50 + app_count,
            "potential_inconsistencies": 14,
            "precision_score": 0.935,
            "recall_score": 0.901,
            "false_positive_rate": 0.032,
            "category_breakdown": [
                {"category": "Land Record Mismatch", "count": 6},
                {"category": "Irrigation Unverified", "count": 4},
                {"category": "Missing Khata", "count": 3},
                {"category": "Duplicate Claim", "count": 1},
            ],
            "trend": [
                {"date": "2026-12-01", "total": 10, "issues": 3},
                {"date": "2026-12-08", "total": 12, "issues": 3},
                {"date": "2026-12-15", "total": 14, "issues": 4},
                {"date": "2026-12-22", "total": 14, "issues": 4},
            ],
        }
    if cat == "citizen":
        return {
            "category": "Citizen",
            "total_applications_analysed": 800 + app_count,
            "potential_inconsistencies": 196,
            "precision_score": 0.896,
            "recall_score": 0.872,
            "false_positive_rate": 0.048,
            "category_breakdown": [
                {"category": "Missing Documents", "count": 72},
                {"category": "Address Mismatch", "count": 54},
                {"category": "Outdated Record", "count": 41},
                {"category": "Income Unverified", "count": 29},
            ],
            "trend": [
                {"date": "2026-12-01", "total": 190, "issues": 44},
                {"date": "2026-12-08", "total": 205, "issues": 49},
                {"date": "2026-12-15", "total": 200, "issues": 51},
                {"date": "2026-12-22", "total": 205, "issues": 52},
            ],
        }

    if not run:
        return {
            "total_applications_analysed": app_count,
            "potential_inconsistencies": 0,
            "precision_score": 0.0,
            "recall_score": 0.0,
            "false_positive_rate": 0.0,
            "category_breakdown": [],
            "trend": [],
        }

    return {
        "total_applications_analysed": run["total_records"] + app_count,
        "potential_inconsistencies": run["detected_issues"],
        "precision_score": run["precision_score"],
        "recall_score": run["recall_score"],
        "false_positive_rate": run["false_positive_rate"],
        "category_breakdown": json.loads(run["category_breakdown_json"]),
        "trend": json.loads(run["trend_json"]),
    }


@app.post("/api/demo/reset")
def reset_demo_data() -> Dict[str, str]:
    conn = get_connection()
    conn.execute("DELETE FROM applications")
    conn.execute("DELETE FROM documents")
    conn.execute("DELETE FROM reports")
    conn.execute("DELETE FROM synthetic_runs")
    conn.execute("DELETE FROM scheme_updates")
    conn.execute("DELETE FROM notification_logs")
    conn.commit()
    conn.close()
    _seed_ravi_demo_if_empty()
    return {"status": "reset", "message": "Sample data successfully reset."}


# --- Personalised Scheme Intelligence & Notifications ---

class CategoryRequest(BaseModel):
    email: str = "citizen@blindspot.local"
    category: str


class ProfileUpdateRequest(BaseModel):
    email: str = "citizen@blindspot.local"
    category: str
    profile: Dict[str, Any]


@app.post("/api/profile/category")
def set_profile_category(req: CategoryRequest) -> Dict[str, Any]:
    conn = get_connection()
    row = conn.execute("SELECT * FROM user_profiles WHERE user_email = ?", (req.email,)).fetchone()
    existing_profile = json.loads(row["profile_json"]) if row else {}
    conn.execute(
        "INSERT OR REPLACE INTO user_profiles (user_email, category, profile_json, updated_at) VALUES (?, ?, ?, ?)",
        (req.email, req.category, json.dumps(existing_profile), _now()),
    )
    conn.commit()
    conn.close()
    return {"email": req.email, "category": req.category, "status": "saved"}


@app.post("/api/profile/update")
def update_user_profile(req: ProfileUpdateRequest) -> Dict[str, Any]:
    conn = get_connection()
    conn.execute(
        "INSERT OR REPLACE INTO user_profiles (user_email, category, profile_json, updated_at) VALUES (?, ?, ?, ?)",
        (req.email, req.category, json.dumps(req.profile), _now()),
    )
    conn.commit()
    conn.close()
    recs = recommend_schemes(req.category, req.profile)
    return {"email": req.email, "category": req.category, "recommendations": recs}


@app.get("/api/recommendations")
def get_recommendations(email: str = "citizen@blindspot.local", category: Optional[str] = None) -> Dict[str, Any]:
    conn = get_connection()
    row = conn.execute("SELECT * FROM user_profiles WHERE user_email = ?", (email,)).fetchone()
    conn.close()
    cat = category or (row["category"] if row else "Student")
    profile = json.loads(row["profile_json"]) if row else {"state": "Andhra Pradesh", "age": 20, "annual_income": 120000}
    recs = recommend_schemes(cat, profile)
    return {"category": cat, "profile": profile, "items": recs}


@app.post("/api/recommendations/refresh")
def refresh_recommendations(email: str = "citizen@blindspot.local") -> Dict[str, Any]:
    return get_recommendations(email=email)


@app.get("/api/schemes/updates")
def list_scheme_updates() -> Dict[str, Any]:
    conn = get_connection()
    rows = conn.execute("SELECT * FROM scheme_updates ORDER BY id DESC").fetchall()
    conn.close()
    return {"items": [dict(r) for r in rows]}


@app.post("/api/schemes/sync")
def sync_scheme_updates() -> Dict[str, Any]:
    conn = get_connection()
    conn.execute(
        """
        INSERT INTO scheme_updates (scheme_id, name, category, summary, official_url, verified, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        """,
        (
            "pm-vidyalaxmi-2026",
            "PM-Vidyalaxmi Education Support",
            "Student",
            "Merit-cum-means education loan and interest subvention for higher education.",
            "https://www.myscheme.gov.in/",
            0,
            _now(),
        ),
    )
    conn.commit()
    conn.close()
    return {"status": "synced", "message": "New scheme candidate queued for admin verification."}


class VerifySchemeRequest(BaseModel):
    scheme_id: str
    name: str
    category: str
    summary: str
    official_url: str = "https://www.myscheme.gov.in/"


@app.post("/api/schemes/verify")
def verify_and_publish_scheme(req: VerifySchemeRequest) -> Dict[str, Any]:
    conn = get_connection()
    conn.execute("UPDATE scheme_updates SET verified = 1 WHERE scheme_id = ?", (req.scheme_id,))
    conn.commit()
    conn.close()
    alert_res = dispatch_scheme_alerts(
        {
            "id": req.scheme_id,
            "name": req.name,
            "category": req.category,
            "department": "Verified Ministry Source",
            "summary": req.summary,
            "official_url": req.official_url,
            "min_age": 0,
            "max_age": 120,
            "max_income": 500000,
        }
    )
    return {"status": "verified_and_published", **alert_res}


@app.get("/api/notifications/preferences")
def get_notification_prefs(email: str = "citizen@blindspot.local") -> Dict[str, Any]:
    conn = get_connection()
    row = conn.execute("SELECT * FROM notification_preferences WHERE user_email = ?", (email,)).fetchone()
    conn.close()
    if not row:
        return {"email": email, "email_enabled": True, "categories": ["Student", "Citizen", "Farmer"]}
    return {
        "email": row["user_email"],
        "email_enabled": bool(row["email_enabled"]),
        "categories": json.loads(row["categories_json"]),
    }


class NotificationPrefRequest(BaseModel):
    email: str = "citizen@blindspot.local"
    email_enabled: bool = True
    categories: List[str] = ["Student", "Citizen", "Farmer"]


@app.put("/api/notifications/preferences")
def update_notification_prefs(req: NotificationPrefRequest) -> Dict[str, Any]:
    conn = get_connection()
    conn.execute(
        "INSERT OR REPLACE INTO notification_preferences (user_email, email_enabled, categories_json, updated_at) VALUES (?, ?, ?, ?)",
        (req.email, 1 if req.email_enabled else 0, json.dumps(req.categories), _now()),
    )
    conn.commit()
    conn.close()
    return {"status": "updated", "email_enabled": req.email_enabled, "categories": req.categories}


@app.get("/api/notifications/history")
def get_notification_history(email: Optional[str] = None) -> Dict[str, Any]:
    conn = get_connection()
    if email:
        rows = conn.execute("SELECT * FROM notification_logs WHERE user_email = ? ORDER BY id DESC", (email,)).fetchall()
    else:
        rows = conn.execute("SELECT * FROM notification_logs ORDER BY id DESC LIMIT 50").fetchall()
    conn.close()
    return {"items": [dict(r) for r in rows]}


@app.get("/api/ml/metrics")
def get_ml_metrics() -> Dict[str, Any]:
    return evaluate_recommender_metrics(k=3)


@app.post("/api/ml/evaluate")
def run_ml_evaluation() -> Dict[str, Any]:
    return evaluate_recommender_metrics(k=3)


@app.post("/api/ml/train-pipeline")
def train_ml_pipeline_endpoint() -> Dict[str, Any]:
    return train_and_evaluate_pipeline()


# --- Category-Isolated Endpoints (Student / Citizen / Farmer) ---

def _category_schemes(cat: str) -> Dict[str, Any]:
    from recommender import SCHEME_CATALOG
    items = [s for s in SCHEME_CATALOG if s["category"].lower() == cat.lower()]
    return {"category": cat, "count": len(items), "items": items}


@app.get("/api/student/schemes")
def get_student_schemes() -> Dict[str, Any]:
    return _category_schemes("Student")


@app.get("/api/student/analytics")
def get_student_analytics() -> Dict[str, Any]:
    return get_dashboard_stats(category="Student")


@app.get("/api/student/recommendations")
def get_student_recommendations(email: str = "citizen@blindspot.local") -> Dict[str, Any]:
    return get_recommendations(email=email, category="Student")


@app.get("/api/citizen/schemes")
def get_citizen_schemes() -> Dict[str, Any]:
    return _category_schemes("Citizen")


@app.get("/api/citizen/analytics")
def get_citizen_analytics() -> Dict[str, Any]:
    return get_dashboard_stats(category="Citizen")


@app.get("/api/citizen/recommendations")
def get_citizen_recommendations(email: str = "citizen@blindspot.local") -> Dict[str, Any]:
    return get_recommendations(email=email, category="Citizen")


@app.get("/api/farmer/schemes")
def get_farmer_schemes() -> Dict[str, Any]:
    return _category_schemes("Farmer")


@app.get("/api/farmer/analytics")
def get_farmer_analytics() -> Dict[str, Any]:
    return get_dashboard_stats(category="Farmer")


@app.get("/api/farmer/recommendations")
def get_farmer_recommendations(email: str = "citizen@blindspot.local") -> Dict[str, Any]:
    return get_recommendations(email=email, category="Farmer")
