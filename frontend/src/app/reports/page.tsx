"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { fetchApi } from "@/lib/api";
import { FileCheck2, ArrowRight } from "lucide-react";

interface ReportSummary {
  ref_id: string;
  scheme_id: string;
  status: string;
  applicant_name: string;
  state: string;
  district: string;
  created_at: string;
}

export default function ReportsListPage() {
  const [reports, setReports] = useState<ReportSummary[]>([]);

  useEffect(() => {
    fetchApi<ReportSummary[]>("/api/reports").then(setReports).catch(() => {});
  }, []);

  return (
    <AppShell>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">Investigation Reports</h1>
          <p className="text-sm text-slate-500">
            Select an application reference to view its detailed verification report.
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm divide-y divide-slate-100">
          {reports.map((r) => (
            <Link
              key={r.ref_id}
              href={`/reports/${r.ref_id}`}
              className="flex items-center justify-between p-5 hover:bg-slate-50 transition-colors"
            >
              <div className="flex items-center gap-4">
                <div className="w-10 h-10 rounded-xl bg-navy-900 text-cyan-400 flex items-center justify-center">
                  <FileCheck2 className="w-5 h-5" />
                </div>
                <div>
                  <p className="font-semibold text-navy-900">
                    {r.applicant_name} <span className="text-xs font-mono text-slate-400">#{r.ref_id}</span>
                  </p>
                  <p className="text-xs text-slate-500">
                    {r.scheme_id} • {r.district}, {r.state}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <span
                  className={`text-xs font-semibold px-2.5 py-1 rounded-full ${
                    r.status === "Needs Review"
                      ? "bg-amber-50 text-amber-700"
                      : "bg-teal-50 text-teal-700"
                  }`}
                >
                  {r.status}
                </span>
                <ArrowRight className="w-4 h-4 text-slate-400" />
              </div>
            </Link>
          ))}
        </div>
      </div>
    </AppShell>
  );
}
