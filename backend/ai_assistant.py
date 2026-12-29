import os
from typing import Any, Dict, List
import httpx


def generate_grounded_reply(
    message: str,
    schemes: List[Dict[str, Any]],
    user_category: str = "Citizen",
) -> Dict[str, str]:
    """
    Server-side AI assistant using Google Gemini when GEMINI_API_KEY is configured,
    with a deterministic, scheme-grounded fallback when no key is set.
    """
    api_key = os.environ.get("GEMINI_API_KEY", "").strip()
    model = os.environ.get("GEMINI_MODEL", "gemini-2.0-flash").strip()
    scheme_context = "\n".join(
        f"- {s['name']} ({s['category']}): {s['summary']} | Required: {', '.join(s.get('required_documents', []))} | URL: {s.get('official_url', '')}"
        for s in schemes[:12]
    )

    if api_key and api_key != "your_api_key_here":
        prompt = (
            "You are the BLINDSPOT AI Assistant. Answer in simple, clear English (or Telugu if the user writes in Telugu). "
            f"The user's verified category is: {user_category}. "
            "Only use the verified scheme information below. Never invent scheme names, benefit amounts, or URLs, and never guarantee eligibility/approval. "
            "Do not ask for Aadhaar, bank, or sensitive personal numbers.\n\n"
            f"Verified Schemes:\n{scheme_context}\n\nUser Question: {message}"
        )
        try:
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"
            resp = httpx.post(
                url,
                json={"contents": [{"parts": [{"text": prompt}]}]},
                timeout=12.0,
            )
            if resp.status_code == 200:
                data = resp.json()
                text = data["candidates"][0]["content"]["parts"][0]["text"].strip()
                return {"answer": text, "mode": "gemini-grounded"}
        except Exception:
            pass

    t = message.lower()
    if any(w in t for w in ["document", "paper", "proof", "prepare"]):
        ans = "Start with the document list on the official scheme page. Common requirements include identity, residence, income, or land records. Avoid sharing sensitive numbers here."
    elif any(w in t for w in ["educat", "school", "student", "scholar"]):
        ans = "For education support, check National Scholarship criteria: study level, institution bonafide, and annual family income <= 200,000."
    elif any(w in t for w in ["farm", "agri", "livelihood", "kisan"]):
        ans = "For farmer support (e.g., PM-KISAN), verify your Identity Proof, Land Record (RoR / Khata), and Income Declaration."
    elif any(w in t for w in ["health", "medical", "ayushman"]):
        ans = "For health coverage (e.g., Ayushman Bharat), check household registry and annual income criteria on the official portal."
    elif any(w in t for w in ["housing", "home", "rent"]):
        ans = "For housing assistance, verify Identity Proof, Income Certificate, and Land/Plot Document."
    elif any(w in t for w in ["official", "verify", "real", "source"]):
        ans = "Always confirm scheme details, deadlines, and application links on the official government department portal."
    else:
        ans = "I can help you explore schemes, check required documents, or understand verification steps. Please share only general details."
    return {"answer": ans, "mode": "local-deterministic"}
