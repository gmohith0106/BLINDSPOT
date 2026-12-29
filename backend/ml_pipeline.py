from pathlib import Path
from typing import Any, Dict

import joblib
import pandas as pd
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, f1_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline

DATASETS_DIR = Path(__file__).parent / "datasets"
ARTIFACTS_DIR = Path(__file__).parent / "ml_artifacts"
MODEL_PATH = ARTIFACTS_DIR / "grievance_clf.joblib"


def train_and_evaluate_pipeline() -> Dict[str, Any]:
    """
    Backend-only ML pipeline trained on:
    - grievance.csv (TF-IDF + LogisticRegression for citizen grievance/barrier classification)
    - student_dataset.csv (academic performance & scholarship need profiling)
    - agriculture_dataset.csv (farm area, irrigation & crop yield profiling)
    """
    ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)

    grievance_df = pd.read_csv(DATASETS_DIR / "grievance.csv").dropna(subset=["grievance_text", "category"])
    X_train, X_test, y_train, y_test = train_test_split(
        grievance_df["grievance_text"],
        grievance_df["category"],
        test_size=0.2,
        random_state=42,
        stratify=grievance_df["category"],
    )

    clf = Pipeline(
        [
            ("tfidf", TfidfVectorizer(max_features=3000, stop_words="english")),
            ("lr", LogisticRegression(max_iter=500, random_state=42)),
        ]
    )
    clf.fit(X_train, y_train)
    preds = clf.predict(X_test)
    acc = round(float(accuracy_score(y_test, preds)), 4)
    f1 = round(float(f1_score(y_test, preds, average="weighted")), 4)

    joblib.dump(clf, MODEL_PATH)

    student_df = pd.read_csv(DATASETS_DIR / "student_dataset.csv")
    agri_df = pd.read_csv(DATASETS_DIR / "agriculture_dataset.csv")

    return {
        "status": "trained",
        "model_artifact": str(MODEL_PATH.name),
        "grievance_classifier": {
            "records": int(len(grievance_df)),
            "classes": int(grievance_df["category"].nunique()),
            "test_accuracy": acc,
            "weighted_f1": f1,
        },
        "student_dataset": {
            "records": int(len(student_df)),
            "grades": student_df["Grade"].value_counts().to_dict() if "Grade" in student_df else {},
        },
        "agriculture_dataset": {
            "records": int(len(agri_df)),
            "avg_farm_area_acres": round(float(agri_df["Farm_Area(acres)"].mean()), 2) if "Farm_Area(acres)" in agri_df else 0.0,
            "crops": agri_df["Crop_Type"].value_counts().to_dict() if "Crop_Type" in agri_df else {},
        },
    }


def predict_grievance_category(text: str) -> str:
    if not MODEL_PATH.exists():
        train_and_evaluate_pipeline()
    clf = joblib.load(MODEL_PATH)
    return str(clf.predict([text])[0])
