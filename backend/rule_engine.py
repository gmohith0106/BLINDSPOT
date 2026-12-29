from typing import Any, Dict, List


def evaluate_application(
    application: Dict[str, Any],
    scheme: Dict[str, Any],
    documents: List[Dict[str, Any]],
) -> Dict[str, Any]:
    """
    Deterministic rule engine comparing applicant details and extracted document fields
    against configurable scheme requirements.
    Never makes final eligibility decisions; outputs warnings for human verification.
    """
    rules = scheme.get("rules", {})
    required_docs = scheme.get("required_documents", [])

    issues: List[Dict[str, Any]] = []
    missing_documents: List[str] = []
    conflicting_info: List[Dict[str, Any]] = []
    verification_steps: List[str] = []

    uploaded_types = [d.get("doc_category", "").lower() for d in documents]
    uploaded_names = [d.get("filename", "").lower() for d in documents]

    # 1. Check required documents
    for req in required_docs:
        req_lower = req.lower()
        found = any(
            req_lower.split()[0] in ut or req_lower.split()[0] in un
            for ut, un in zip(uploaded_types, uploaded_names)
        )
        if not found:
            missing_documents.append(req)
            issues.append(
                {
                    "title": f"Missing {req}",
                    "category": "Missing Document",
                    "severity": "high",
                    "rule_involved": f"{scheme['name']} requires '{req}' (Effective {scheme['effective_date']})",
                    "evidence_used": f"Uploaded documents: {', '.join([d.get('filename', 'none') for d in documents]) or 'None'}",
                    "explanation": f"No uploaded document matched '{req}'. Applications without required supporting documents are frequently delayed or excluded.",
                }
            )
            verification_steps.append(f"Upload a clear copy of {req} and re-run the check.")

    # 2. Check income threshold
    max_income = rules.get("max_annual_income")
    app_income = application.get("annual_income")
    if max_income is not None and app_income is not None:
        if float(app_income) > float(max_income):
            issues.append(
                {
                    "title": "Reported income exceeds sample scheme threshold",
                    "category": "Threshold Warning",
                    "severity": "medium",
                    "rule_involved": f"Maximum annual income <= {max_income:,.0f}",
                    "evidence_used": f"Applicant reported annual_income = {float(app_income):,.0f}",
                    "explanation": f"The reported annual income ({float(app_income):,.0f}) is above the configured sample limit ({max_income:,.0f}). Verify if exemptions or updated certificates apply.",
                }
            )
            verification_steps.append("Confirm annual household income against your latest income certificate.")

    # 3. Check land area rules & land-record mismatch (Ravi's demo scenario)
    app_land = application.get("land_area_acres")
    min_land = rules.get("min_land_acres")
    max_land = rules.get("max_land_acres")

    if app_land is not None:
        if min_land is not None and float(app_land) < float(min_land):
            issues.append(
                {
                    "title": "Landholding below minimum threshold",
                    "category": "Threshold Warning",
                    "severity": "medium",
                    "rule_involved": f"Minimum landholding >= {min_land} acres",
                    "evidence_used": f"Applicant reported land_area_acres = {app_land}",
                    "explanation": "Reported cultivable land is below the minimum sample requirement.",
                }
            )
        if max_land is not None and float(app_land) > float(max_land):
            issues.append(
                {
                    "title": "Landholding above small/marginal threshold",
                    "category": "Threshold Warning",
                    "severity": "medium",
                    "rule_involved": f"Maximum landholding <= {max_land} acres",
                    "evidence_used": f"Applicant reported land_area_acres = {app_land}",
                    "explanation": "Reported landholding exceeds the sample scheme limit.",
                }
            )

    # 4. Cross-check extracted document fields against application form
    for doc in documents:
        fields = doc.get("extracted_fields", {})
        doc_name = fields.get("name")
        if rules.get("require_name_match") and doc_name:
            if doc_name.strip().lower() != application.get("applicant_name", "").strip().lower():
                conflicting_info.append(
                    {
                        "field": "Applicant Name",
                        "application_value": application.get("applicant_name"),
                        "document_value": doc_name,
                        "source_document": doc.get("filename"),
                    }
                )
                issues.append(
                    {
                        "title": "Name mismatch between form and document",
                        "category": "Name Mismatch",
                        "severity": "high",
                        "rule_involved": "Applicant name must match supporting identity/land records",
                        "evidence_used": f"Form: '{application.get('applicant_name')}' vs {doc.get('filename')}: '{doc_name}'",
                        "explanation": "Even minor spelling or initials differences between the application and supporting documents can trigger automated rejection.",
                    }
                )
                verification_steps.append(
                    f"Verify spelling of '{application.get('applicant_name')}' against {doc.get('filename')}."
                )

        doc_land = fields.get("land_area_acres")
        if rules.get("require_land_record_match") and doc_land is not None and app_land is not None:
            if abs(float(doc_land) - float(app_land)) > 0.05:
                conflicting_info.append(
                    {
                        "field": "Land Area (Acres)",
                        "application_value": f"{app_land} acres",
                        "document_value": f"{doc_land} acres",
                        "source_document": doc.get("filename"),
                    }
                )
                issues.append(
                    {
                        "title": "Land record mismatch",
                        "category": "Data Mismatch",
                        "severity": "high",
                        "rule_involved": "Declared landholding must match official Land Record (RoR / Khata)",
                        "evidence_used": f"Form: {app_land} acres vs {doc.get('filename')}: {doc_land} acres",
                        "explanation": f"Your application states {app_land} acres, but {doc.get('filename')} lists {doc_land} acres. Land-record mismatches are a leading cause of wrongful exclusion.",
                    }
                )
                verification_steps.append(
                    "Visit your local revenue/land records office or portal to reconcile the Khata/RoR acreage before final submission."
                )

    if not verification_steps:
        verification_steps.append("No discrepancies found in sample checks. Keep copies of all uploaded documents for official verification.")

    status = "Needs Review" if issues else "No Issues Detected"
    confidence_note = (
        "High confidence: Deterministic rule checks completed against extracted fields."
        if documents
        else "Moderate confidence: No supporting documents were uploaded for cross-verification."
    )

    return {
        "status": status,
        "issues": issues,
        "missing_documents": missing_documents,
        "conflicting_info": conflicting_info,
        "confidence_note": confidence_note,
        "verification_steps": verification_steps,
    }
