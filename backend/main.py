import csv
import io
import json
import os
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, RedirectResponse, StreamingResponse
from pydantic import BaseModel, Field

from database import get_connection, init_db
from dataset_engine import analyze_synthetic_dataset, generate_synthetic_dataset
from doc_processor import process_document
from rule_engine import evaluate_application

init_db()

app = FastAPI(
    title="BLINDSPOT API",
    description="AI-assisted Government Benefit Investigation & Exclusion Detection Platform (Synthetic Demo)",
    version="1.0.0",
)

origins = os.environ.get("CORS_ORIGINS", "http://localhost:3000").split(",")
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


@app.get("/")
def serve_frontend():
    return FileResponse("static/index.html")


@app.get("/portal")
def redirect_portal():
    return RedirectResponse(url="http://localhost:3000/dashboard")


@app.get("/portal.html")
def redirect_portal_html():
    return RedirectResponse(url="/")


@app.get("/api/health")
def health() -> Dict[str, str]:
    return {"status": "ok", "service": "BLINDSPOT API", "mode": "synthetic-demo"}


class ChatRequest(BaseModel):
    message: str


@app.post("/api/assistant/chat")
def assistant_chat(req: ChatRequest) -> Dict[str, str]:
    t = req.message.lower()
    if any(w in t for w in ["document", "paper", "proof", "prepare"]):
        ans = "Start with the document list on the official scheme page. Requests can include identity, residence, income, education, or household records, but requirements differ. Avoid sharing document numbers here."
    elif any(w in t for w in ["educat", "school", "student", "scholar"]):
        ans = "For education support, check your study level, institution, location, and any published income or category criteria. Confirm eligibility, deadlines, and required documents on the official education department page."
    elif any(w in t for w in ["farm", "agri", "livelihood", "work", "job", "skill", "employ"]):
        ans = "Support can depend on location, work situation, and the programme. Search the relevant official department or local administration site, then verify eligibility, dates, and application steps there."
    elif any(w in t for w in ["health", "medical"]):
        ans = "Health support rules vary by location and household circumstances. Check the official health department or programme portal for coverage and current enrollment steps."
    elif any(w in t for w in ["housing", "home", "rent"]):
        ans = "Housing programmes may use different location, household, and income criteria. Start with the official housing department or local authority and confirm current application steps."
    elif any(w in t for w in ["official", "verify", "real", "source", "scam"]):
        ans = "Look for a page published by the responsible government department or an official government portal. Confirm the scheme name, latest date, eligibility, application URL, and contact details."
    else:
        ans = "I can help with education, livelihood, health, housing, family support, document preparation, or checking official sources. Share only general details."
    return {"answer": ans, "mode": "local-deterministic"}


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
def get_dashboard_stats() -> Dict[str, Any]:
    conn = get_connection()
    app_count = conn.execute("SELECT COUNT(*) FROM applications").fetchone()[0]
    run = conn.execute("SELECT * FROM synthetic_runs ORDER BY id DESC LIMIT 1").fetchone()
    conn.close()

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
    conn.commit()
    conn.close()
    _seed_ravi_demo_if_empty()
    return {"status": "reset", "message": "Sample data and Ravi demo restored."}
