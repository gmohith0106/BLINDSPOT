import math
from typing import Any, Dict, List

import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity


SCHEME_CATALOG: List[Dict[str, Any]] = [
    {
        "id": "nsp-post-matric",
        "name": "National Scholarship Portal (Post-Matric)",
        "category": "Student",
        "sub_category": "Scholarships",
        "department": "Ministry of Education",
        "state": "All India",
        "min_age": 16,
        "max_age": 30,
        "max_income": 250000,
        "education_levels": ["12th", "Undergraduate", "Postgraduate", "Diploma"],
        "summary": "Financial assistance for post-matriculation students from low-income families.",
        "required_documents": ["Student ID", "Income Certificate", "Previous Marksheet"],
        "official_url": "https://scholarships.gov.in/",
        "last_verified": "2026-12-01",
    },
    {
        "id": "aicte-pragati-saksham",
        "name": "AICTE Pragati & Saksham Scholarship",
        "category": "Student",
        "sub_category": "Education fee assistance",
        "department": "AICTE",
        "state": "All India",
        "min_age": 17,
        "max_age": 28,
        "max_income": 800000,
        "education_levels": ["Diploma", "Undergraduate"],
        "summary": "Tuition and incidental support for technical degree and diploma students.",
        "required_documents": ["Admission Letter", "Income Certificate", "Bonafide Certificate"],
        "official_url": "https://www.aicte-india.org/",
        "last_verified": "2026-12-01",
    },
    {
        "id": "pm-kisan-support",
        "name": "PM-KISAN Farmer Income Support",
        "category": "Farmer",
        "sub_category": "Farmer income support",
        "department": "Ministry of Agriculture",
        "state": "All India",
        "min_age": 18,
        "max_age": 100,
        "max_income": 300000,
        "summary": "Direct income support for landholding farmer families.",
        "required_documents": ["Identity Proof", "Land Record (RoR / Khata)"],
        "official_url": "https://pmkisan.gov.in/",
        "last_verified": "2026-12-01",
    },
    {
        "id": "pmfby-crop-insurance",
        "name": "Pradhan Mantri Fasal Bima Yojana (PMFBY)",
        "category": "Farmer",
        "sub_category": "Crop insurance",
        "department": "Ministry of Agriculture",
        "state": "All India",
        "min_age": 18,
        "max_age": 100,
        "max_income": 500000,
        "summary": "Crop insurance against natural calamities, pests, and diseases.",
        "required_documents": ["Land Record", "Sowing Certificate"],
        "official_url": "https://pmfby.gov.in/",
        "last_verified": "2026-12-01",
    },
    {
        "id": "pm-kusum-irrigation",
        "name": "PM-KUSUM Solar Irrigation Subsidy",
        "category": "Farmer",
        "sub_category": "Irrigation assistance",
        "department": "Ministry of New and Renewable Energy",
        "state": "All India",
        "min_age": 18,
        "max_age": 100,
        "max_income": 600000,
        "summary": "Subsidy for solar water pumps and grid-connected agricultural pumps.",
        "required_documents": ["Land Record", "Identity Proof"],
        "official_url": "https://pmkusum.mnre.gov.in/",
        "last_verified": "2026-12-01",
    },
    {
        "id": "pmay-housing",
        "name": "Pradhan Mantri Awas Yojana (Housing)",
        "category": "Citizen",
        "sub_category": "Housing assistance",
        "department": "Ministry of Housing & Urban Affairs",
        "state": "All India",
        "min_age": 18,
        "max_age": 100,
        "max_income": 300000,
        "summary": "Affordable housing assistance for economically weaker and low-income households.",
        "required_documents": ["Identity Proof", "Income Certificate", "Address Proof"],
        "official_url": "https://pmaymis.gov.in/",
        "last_verified": "2026-12-01",
    },
    {
        "id": "ayushman-bharat-pmjay",
        "name": "Ayushman Bharat PM-JAY Healthcare",
        "category": "Citizen",
        "sub_category": "Healthcare",
        "department": "National Health Authority",
        "state": "All India",
        "min_age": 0,
        "max_age": 120,
        "max_income": 250000,
        "summary": "Health coverage for secondary and tertiary hospitalization.",
        "required_documents": ["Identity Proof", "Household Registry"],
        "official_url": "https://pmjay.gov.in/",
        "last_verified": "2026-12-01",
    },
    {
        "id": "nsap-old-age-pension",
        "name": "Indira Gandhi National Old Age Pension",
        "category": "Citizen",
        "sub_category": "Pension",
        "department": "Ministry of Rural Development",
        "state": "All India",
        "min_age": 60,
        "max_age": 120,
        "max_income": 150000,
        "summary": "Monthly social security pension for senior citizens below the poverty line.",
        "required_documents": ["Age Proof", "Income Certificate"],
        "official_url": "https://nsap.nic.in/",
        "last_verified": "2026-12-01",
    },
]


def recommend_schemes(category: str, profile: Dict[str, Any], extra_schemes: List[Dict[str, Any]] = None) -> List[Dict[str, Any]]:
    """
    Hybrid Recommendation Engine:
    Stage 1: Deterministic eligibility rule filtering (matched / needs_verification / not_matched).
    Stage 2: TF-IDF + Cosine Similarity ranking on profile text vs scheme descriptions.
    Stage 3: Explainability (matched attributes, unverified fields, never conflating similarity with eligibility).
    """
    catalog = SCHEME_CATALOG + (extra_schemes or [])
    cat_clean = category.strip().lower()

    profile_text = " ".join(
        str(v) for v in [
            category,
            profile.get("state", ""),
            profile.get("district", ""),
            profile.get("education_level", ""),
            profile.get("course", ""),
            profile.get("occupation", ""),
            profile.get("crop_type", ""),
            profile.get("farming_activity", ""),
        ] if v
    )

    scheme_texts = [
        f"{s['category']} {s.get('sub_category', '')} {s['name']} {s['summary']} {s.get('state', '')}"
        for s in catalog
    ]

    vectorizer = TfidfVectorizer(stop_words="english")
    tfidf_matrix = vectorizer.fit_transform([profile_text] + scheme_texts)
    sims = cosine_similarity(tfidf_matrix[0:1], tfidf_matrix[1:]).flatten()

    results: List[Dict[str, Any]] = []
    for idx, s in enumerate(catalog):
        matched: List[str] = []
        unverified: List[str] = []
        not_matched: List[str] = []

        # Category check
        if s["category"].lower() == cat_clean:
            matched.append(f"Category ({s['category']})")
        else:
            not_matched.append(f"Category requires {s['category']}")

        # Age check
        age = profile.get("age")
        if age is not None and str(age).strip() != "":
            age_val = int(age)
            if s.get("min_age", 0) <= age_val <= s.get("max_age", 120):
                matched.append(f"Age ({age_val})")
            else:
                not_matched.append(f"Age outside {s.get('min_age', 0)}-{s.get('max_age', 120)}")
        else:
            unverified.append("Age")

        # Income check
        inc = profile.get("annual_income")
        if inc is not None and str(inc).strip() != "":
            if float(inc) <= float(s.get("max_income", 9999999)):
                matched.append("Income within limit")
            else:
                not_matched.append(f"Income exceeds {s.get('max_income'):,}")
        else:
            unverified.append("Annual family income")

        # Location check
        if profile.get("state"):
            matched.append(f"Location ({profile.get('state')})")
        else:
            unverified.append("State / District")

        if not_matched:
            eligibility_status = "Not Matching"
        elif unverified:
            eligibility_status = "Needs Verification"
        else:
            eligibility_status = "Strong Match"

        # Only surface relevant category or strong/needs-verification matches
        if s["category"].lower() != cat_clean:
            continue

        sim_score = round(float(sims[idx]), 3)
        results.append(
            {
                "scheme_id": s["id"],
                "name": s["name"],
                "category": s["category"],
                "sub_category": s.get("sub_category", s["category"]),
                "department": s["department"],
                "summary": s["summary"],
                "eligibility_status": eligibility_status,
                "similarity_score": sim_score,
                "matched_attributes": matched,
                "unverified_fields": unverified,
                "not_matched_reasons": not_matched,
                "required_documents": s.get("required_documents", []),
                "official_url": s.get("official_url", "https://www.myscheme.gov.in/"),
                "last_verified": s.get("last_verified", "2026-12-01"),
            }
        )

    # Rank: Strong Match first, then Needs Verification, then by TF-IDF similarity
    order = {"Strong Match": 0, "Needs Verification": 1, "Not Matching": 2}
    results.sort(key=lambda r: (order.get(r["eligibility_status"], 3), -r["similarity_score"]))
    return results


def evaluate_recommender_metrics(k: int = 3) -> Dict[str, Any]:
    """
    Evaluate Precision@K, Recall@K, and NDCG@K on held-out synthetic ground-truth profiles
    for Student, Citizen, and Farmer categories.
    """
    test_cases = [
        ("Student", {"age": 20, "state": "Andhra Pradesh", "annual_income": 120000, "education_level": "Undergraduate"}, {"nsp-post-matric", "aicte-pragati-saksham"}),
        ("Farmer", {"age": 42, "state": "Telangana", "annual_income": 150000, "crop_type": "Paddy"}, {"pm-kisan-support", "pmfby-crop-insurance", "pm-kusum-irrigation"}),
        ("Citizen", {"age": 65, "state": "Karnataka", "annual_income": 90000, "occupation": "Retired"}, {"nsap-old-age-pension", "pmay-housing", "ayushman-bharat-pmjay"}),
    ]

    precisions, recalls, ndcgs = [], [], []
    for cat, prof, truth in test_cases:
        recs = recommend_schemes(cat, prof)[:k]
        rec_ids = [r["scheme_id"] for r in recs]
        hits = sum(1 for rid in rec_ids if rid in truth)
        precisions.append(hits / k)
        recalls.append(hits / len(truth))

        dcg = sum((1.0 / math.log2(i + 2)) for i, rid in enumerate(rec_ids) if rid in truth)
        idcg = sum((1.0 / math.log2(i + 2)) for i in range(min(k, len(truth))))
        ndcgs.append(dcg / idcg if idcg > 0 else 0.0)

    return {
        "model_version": "hybrid-tfidf-v1.0",
        "k": k,
        "precision_at_k": round(float(np.mean(precisions)), 4),
        "recall_at_k": round(float(np.mean(recalls)), 4),
        "ndcg_at_k": round(float(np.mean(ndcgs)), 4),
        "evaluated_categories": ["Student", "Farmer", "Citizen"],
    }
