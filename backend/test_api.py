from fastapi.testclient import TestClient
from main import app

client = TestClient(app)


def test_health():
    r = client.get("/api/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"


def test_schemes():
    r = client.get("/api/schemes")
    assert r.status_code == 200
    data = r.json()
    assert len(data["items"]) >= 6


def test_ravi_demo_report():
    r = client.get("/api/reports/AP20260147")
    assert r.status_code == 200
    data = r.json()
    assert data["applicant"]["applicant_name"] == "Ravi Kumar"
    assert data["status"] == "Needs Review"
    assert any("Land record mismatch" in i["title"] for i in data["issues"])


def test_dataset_analysis():
    r = client.post("/api/dataset/analyze", json={"n_records": 1000, "seed": 42})
    assert r.status_code == 200
    data = r.json()
    assert data["total_records"] == 1000
    assert data["precision_score"] > 0.7
    assert data["recall_score"] > 0.7
