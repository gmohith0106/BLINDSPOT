import io
import re
from typing import Any, Dict

from PIL import Image
from pypdf import PdfReader

try:
    import pytesseract
    HAS_TESSERACT = True
except Exception:
    HAS_TESSERACT = False


def extract_fields_from_text(text: str, filename: str = "") -> Dict[str, Any]:
    """Parse structured fields from extracted document text using deterministic regex patterns."""
    fields: Dict[str, Any] = {}

    name_match = re.search(r"(?:Name|Applicant)\s*[:\-]\s*([A-Za-z\s\.]{2,50})", text, re.IGNORECASE)
    if name_match:
        fields["name"] = name_match.group(1).strip().splitlines()[0].strip()

    dob_match = re.search(r"(?:DOB|Date of Birth)\s*[:\-]\s*(\d{2}[-/]\d{2}[-/]\d{4}|\d{4}[-/]\d{2}[-/]\d{2})", text, re.IGNORECASE)
    if dob_match:
        fields["dob"] = dob_match.group(1).strip()

    land_match = re.search(r"(?:Land|Area|Acreage|Khata Area)\s*[:\-]?\s*(\d+(?:\.\d+)?)\s*(?:acres?|ac)?", text, re.IGNORECASE)
    if land_match:
        fields["land_area_acres"] = float(land_match.group(1))

    income_match = re.search(r"(?:Income|Annual Income)\s*[:\-]?\s*(?:Rs\.?|INR)?\s*(\d[\d,]*)", text, re.IGNORECASE)
    if income_match:
        fields["annual_income"] = float(income_match.group(1).replace(",", ""))

    lower_fn = filename.lower()
    lower_txt = text.lower()
    if "land" in lower_fn or "khata" in lower_fn or "ror" in lower_fn or "land" in lower_txt:
        fields["doc_category"] = "Land Record (RoR / Khata)"
    elif "income" in lower_fn or "income" in lower_txt:
        fields["doc_category"] = "Income Declaration"
    elif "id" in lower_fn or "identity" in lower_fn or "card" in lower_fn:
        fields["doc_category"] = "Identity Proof"
    else:
        fields["doc_category"] = "Supporting Document"

    return fields


def process_document(filename: str, content: bytes) -> Dict[str, Any]:
    """Extract text from PDF or image bytes, with graceful demo fallback if OCR binary is unavailable."""
    ext = filename.lower().split(".")[-1] if "." in filename else ""
    extracted_text = ""
    method = "unknown"

    if ext == "pdf":
        method = "pypdf"
        try:
            reader = PdfReader(io.BytesIO(content))
            pages = [page.extract_text() or "" for page in reader.pages]
            extracted_text = "\n".join(pages).strip()
        except Exception as exc:
            extracted_text = f"[PDF read notice: {exc}]"
    elif ext in {"jpg", "jpeg", "png", "webp"}:
        method = "ocr"
        try:
            img = Image.open(io.BytesIO(content))
            if HAS_TESSERACT:
                try:
                    extracted_text = pytesseract.image_to_string(img).strip()
                except Exception:
                    extracted_text = ""
            if not extracted_text:
                extracted_text = (
                    f"Image Document: {filename} ({img.width}x{img.height} {img.format}). "
                    "OCR engine not installed locally; using metadata & filename classification."
                )
        except Exception as exc:
            extracted_text = f"[Image read notice: {exc}]"
    else:
        method = "text"
        try:
            extracted_text = content.decode("utf-8", errors="ignore").strip()
        except Exception:
            extracted_text = ""

    fields = extract_fields_from_text(extracted_text, filename)
    return {
        "filename": filename,
        "file_type": ext,
        "extraction_method": method,
        "extracted_text": extracted_text,
        "extracted_fields": fields,
        "doc_category": fields.get("doc_category", "Supporting Document"),
    }
