"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { fetchApi, getApiUrl } from "@/lib/api";
import { Download, AlertTriangle, CheckCircle2, FileWarning } from "lucide-react";

interface ReportDetail {
  ref_id: string;
  scheme_name: string;
  status: string;
  applicant: {
    applicant_name: string;
    state: string;
    district: string;
    annual_income: number;
    land_area_acres: number;
  };
  issues: {
    title: string;
    category: string;
    severity: string;
    rule_involved: string;
    evidence_used: string;
    explanation: string;
  }[];
  missing_documents: string[];
  conflicting_info: {
    field: string;
    application_value: string;
    document_value: string;
    source_document: string;
  }[];
  confidence_note: string;
  verification_steps: string[];
}

export default function ReportDetailPage() {
  const params = useParams<{ ref_id: string }>();
  const [report, setReport] = useState<ReportDetail | null>(null);

  useEffect(() => {
    if (params?.ref_id) {
      fetchApi<ReportDetail>(`/api/reports/${params.ref_id}`).then(setReport).catch(() => {});
    }
  }, [params?.ref_id]);

  if (!report) {
    return (
      <AppShell>
        <div className="p-8 text-center text-sm text-slate-500">Loading investigation report...</div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-2xl font-bold text-navy-900">Investigation Report</h1>
              <span className="text-xs font-mono px-2.5 py-1 rounded-lg bg-slate-200 text-slate-700">
                #{report.ref_id}
              </span>
            </div>
            <p className="text-sm text-slate-500 mt-1">
              {report.applicant.applicant_name} • {report.scheme_name}
            </p>
          </div>

          <a
            href={getApiUrl(`/api/reports/${report.ref_id}/download`)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-navy-900 hover:bg-navy-800 text-white text-sm font-semibold transition-colors"
          >
            <Download className="w-4 h-4" />
            Download Report
          </a>
        </div>

        {/* Summary Banner */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-slate-400 uppercase">Verification Status</p>
            <p className="text-lg font-bold text-amber-600 mt-0.5">{report.status}</p>
            <p className="text-xs text-slate-500 mt-1">{report.confidence_note}</p>
          </div>
          <div className="text-xs text-slate-500 bg-slate-50 px-4 py-2.5 rounded-xl border border-slate-200 max-w-md">
            A detected mismatch is a warning for human verification, not proof of fraud or wrongful rejection.
          </div>
        </div>

        {/* Issues Detected */}
        <div className="space-y-3">
          <h2 className="text-lg font-semibold text-navy-900 flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-amber-500" />
            Issues Detected ({report.issues.length})
          </h2>
          {report.issues.map((iss, idx) => (
            <div key={idx} className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-navy-900">{iss.title}</span>
                <span className="text-xs font-medium px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-700">
                  {iss.category}
                </span>
              </div>
              <p className="text-sm text-slate-700">{iss.explanation}</p>
              <div className="pt-2 text-xs text-slate-500 space-y-1 border-t border-slate-100">
                <p>
                  <span className="font-semibold text-slate-700">Rule:</span> {iss.rule_involved}
                </p>
                <p>
                  <span className="font-semibold text-slate-700">Evidence:</span> {iss.evidence_used}
                </p>
              </div>
            </div>
          ))}
        </div>

        {/* Missing Documents & Next Steps */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3">
            <h3 className="font-semibold text-navy-900 flex items-center gap-2">
              <FileWarning className="w-4 h-4 text-amber-500" />
              Missing Documents
            </h3>
            {report.missing_documents.length === 0 ? (
              <p className="text-sm text-slate-500">All required sample documents provided.</p>
            ) : (
              <ul className="space-y-1.5 text-sm text-slate-700 list-disc list-inside">
                {report.missing_documents.map((d) => (
                  <li key={d}>{d}</li>
                ))}
              </ul>
            )}
          </div>

          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3">
            <h3 className="font-semibold text-navy-900 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-teal-500" />
              Suggested Verification Steps
            </h3>
            <ul className="space-y-2 text-sm text-slate-700">
              {report.verification_steps.map((s, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="text-teal-600 font-bold">•</span>
                  <span>{s}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
