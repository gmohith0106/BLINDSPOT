import random
from datetime import datetime, timedelta
from typing import Any, Dict, List

import numpy as np
import pandas as pd
from sklearn.ensemble import IsolationForest


STATES = ["Andhra Pradesh", "Telangana", "Karnataka", "Maharashtra", "Odisha", "Tamil Nadu"]
SCHEMES = ["pm-kisan-sample", "national-scholarship-sample", "old-age-pension-sample", "ration-card-sample"]
ERROR_TYPES = ["none", "name_mismatch", "missing_document", "outdated_record", "incorrect_data", "duplicate_record"]


def generate_synthetic_dataset(n_records: int = 1000, seed: int = 42) -> pd.DataFrame:
    """Generate a synthetic dataset of fictional welfare applications with deliberately planted errors."""
    rng = random.Random(seed)
    np_rng = np.random.default_rng(seed)

    rows: List[Dict[str, Any]] = []
    base_date = datetime(2026, 12, 1)

    for i in range(n_records):
        ref_id = f"SYN-{20260000 + i}"
        scheme_id = rng.choice(SCHEMES)
        state = rng.choice(STATES)
        income = float(np_rng.normal(115000, 35000))
        income = max(25000.0, round(income, 2))
        land_acres = round(float(np_rng.uniform(0.5, 4.2)), 2)
        doc_count = 3
        name_similarity = round(float(np_rng.uniform(0.94, 1.0)), 3)
        record_age_days = int(np_rng.integers(5, 180))
        is_duplicate = 0

        # Plant errors in ~24% of records
        planted_error = "none"
        if rng.random() < 0.24:
            planted_error = rng.choices(
                ["name_mismatch", "missing_document", "outdated_record", "incorrect_data", "duplicate_record"],
                weights=[0.25, 0.30, 0.15, 0.20, 0.10],
            )[0]

            if planted_error == "name_mismatch":
                name_similarity = round(float(np_rng.uniform(0.45, 0.72)), 3)
            elif planted_error == "missing_document":
                doc_count = int(np_rng.integers(0, 2))
            elif planted_error == "outdated_record":
                record_age_days = int(np_rng.integers(420, 950))
            elif planted_error == "incorrect_data":
                income = round(float(np_rng.uniform(320000, 680000)), 2)
                land_acres = round(float(np_rng.uniform(6.5, 14.0)), 2)
            elif planted_error == "duplicate_record":
                is_duplicate = 1

        submitted_date = (base_date + timedelta(days=int(np_rng.integers(0, 24)))).strftime("%Y-%m-%d")

        rows.append(
            {
                "ref_id": ref_id,
                "scheme_id": scheme_id,
                "state": state,
                "annual_income": income,
                "land_area_acres": land_acres,
                "doc_count": doc_count,
                "name_similarity": name_similarity,
                "record_age_days": record_age_days,
                "is_duplicate": is_duplicate,
                "submitted_date": submitted_date,
                "planted_error": planted_error,
            }
        )

    return pd.DataFrame(rows)


def analyze_synthetic_dataset(df: pd.DataFrame) -> Dict[str, Any]:
    """
    Run deterministic checks + Scikit-learn IsolationForest anomaly detection on the synthetic dataset,
    then evaluate Precision, Recall, and False-Positive Rate against known planted errors.
    """
    features = df[["annual_income", "land_area_acres", "doc_count", "name_similarity", "record_age_days", "is_duplicate"]]

    iso = IsolationForest(contamination=0.22, random_state=42)
    iso_preds = iso.fit_predict(features)  # -1 = anomaly, 1 = normal

    detected_flags: List[bool] = []
    detected_categories: List[str] = []

    for idx, row in df.iterrows():
        cat = "none"
        if row["doc_count"] < 2:
            cat = "missing_document"
        elif row["name_similarity"] < 0.80:
            cat = "name_mismatch"
        elif row["is_duplicate"] == 1:
            cat = "duplicate_record"
        elif row["record_age_days"] > 365:
            cat = "outdated_record"
        elif row["annual_income"] > 280000 or row["land_area_acres"] > 5.5 or iso_preds[idx] == -1:
            cat = "incorrect_data"

        detected_flags.append(cat != "none")
        detected_categories.append(cat)

    df = df.copy()
    df["detected_issue"] = detected_flags
    df["detected_category"] = detected_categories
    df["has_planted_error"] = df["planted_error"] != "none"

    tp = int(((df["detected_issue"]) & (df["has_planted_error"])).sum())
    fp = int(((df["detected_issue"]) & (~df["has_planted_error"])).sum())
    fn = int(((~df["detected_issue"]) & (df["has_planted_error"])).sum())
    tn = int(((~df["detected_issue"]) & (~df["has_planted_error"])).sum())

    precision = round(tp / (tp + fp), 4) if (tp + fp) > 0 else 0.0
    recall = round(tp / (tp + fn), 4) if (tp + fn) > 0 else 0.0
    fpr = round(fp / (fp + tn), 4) if (fp + tn) > 0 else 0.0

    cat_counts = (
        df[df["detected_category"] != "none"]["detected_category"]
        .value_counts()
        .to_dict()
    )
    category_breakdown = [
        {"category": k.replace("_", " ").title(), "count": int(v)}
        for k, v in cat_counts.items()
    ]

    trend_df = (
        df.groupby("submitted_date")
        .agg(total=("ref_id", "count"), issues=("detected_issue", "sum"))
        .reset_index()
        .sort_values("submitted_date")
    )
    trend = [
        {"date": r["submitted_date"], "total": int(r["total"]), "issues": int(r["issues"])}
        for _, r in trend_df.iterrows()
    ]

    sample_records = df[df["detected_issue"]].head(25).to_dict(orient="records")

    return {
        "total_records": int(len(df)),
        "planted_errors": int(df["has_planted_error"].sum()),
        "detected_issues": int(df["detected_issue"].sum()),
        "precision_score": precision,
        "recall_score": recall,
        "false_positive_rate": fpr,
        "category_breakdown": category_breakdown,
        "trend": trend,
        "records_sample": sample_records,
    }
