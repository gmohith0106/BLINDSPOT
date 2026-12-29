"use client";

import { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { fetchApi, getApiUrl } from "@/lib/api";
import { Play, Download, Loader2 } from "lucide-react";

interface DetectorResult {
  total_records: number;
  planted_errors: number;
  detected_issues: number;
  precision_score: number;
  recall_score: number;
  false_positive_rate: number;
  records_sample: {
    ref_id: string;
    scheme_id: string;
    state: string;
    planted_error: string;
    detected_category: string;
  }[];
}

export default function DetectorPage() {
  const [data, setData] = useState<DetectorResult | null>(null);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    fetchApi<DetectorResult>("/api/dataset/latest").then(setData).catch(() => {});
  }, []);

  const runAnalysis = async () => {
    setRunning(true);
    try {
      const res = await fetchApi<DetectorResult>("/api/dataset/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ n_records: 1000, seed: 42 }),
      });
      setData(res);
    } finally {
      setRunning(false);
    }
  };

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-navy-900">Systemic Blindspot Detector</h1>
            <p className="text-sm text-slate-500">
              Generate 1,000 synthetic applications with planted errors and evaluate ML + rule-based detection.
            </p>
          </div>
          <div className="flex gap-3">
            <button
              onClick={runAnalysis}
              disabled={running}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-500 hover:bg-teal-600 text-navy-950 font-semibold text-sm transition-colors"
            >
              {running ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
              Run Analysis (1,000 Records)
            </button>
            <a
              href={getApiUrl("/api/dataset/download")}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-navy-900 hover:bg-navy-800 text-white text-sm font-semibold transition-colors"
            >
              <Download className="w-4 h-4" />
              Download CSV
            </a>
          </div>
        </div>

        {data && (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
              <div className="bg-white p-4 rounded-2xl border border-slate-200">
                <p className="text-xs text-slate-500 uppercase">Total Records</p>
                <p className="text-2xl font-bold text-navy-900 mt-1">{data.total_records.toLocaleString()}</p>
              </div>
              <div className="bg-white p-4 rounded-2xl border border-slate-200">
                <p className="text-xs text-slate-500 uppercase">Detected Issues</p>
                <p className="text-2xl font-bold text-amber-600 mt-1">{data.detected_issues}</p>
              </div>
              <div className="bg-white p-4 rounded-2xl border border-slate-200">
                <p className="text-xs text-slate-500 uppercase">Precision</p>
                <p className="text-2xl font-bold text-teal-600 mt-1">{(data.precision_score * 100).toFixed(1)}%</p>
              </div>
              <div className="bg-white p-4 rounded-2xl border border-slate-200">
                <p className="text-xs text-slate-500 uppercase">Recall</p>
                <p className="text-2xl font-bold text-cyan-600 mt-1">{(data.recall_score * 100).toFixed(1)}%</p>
              </div>
              <div className="bg-white p-4 rounded-2xl border border-slate-200">
                <p className="text-xs text-slate-500 uppercase">False Positive Rate</p>
                <p className="text-2xl font-bold text-slate-700 mt-1">{(data.false_positive_rate * 100).toFixed(1)}%</p>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="p-4 border-b border-slate-100 font-semibold text-navy-900">
                Sample Flagged Records (Synthetic)
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 text-xs text-slate-500 uppercase">
                    <tr>
                      <th className="px-4 py-3">Ref ID</th>
                      <th className="px-4 py-3">Scheme</th>
                      <th className="px-4 py-3">State</th>
                      <th className="px-4 py-3">Planted Error</th>
                      <th className="px-4 py-3">Detected Category</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.records_sample.slice(0, 12).map((r) => (
                      <tr key={r.ref_id} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5 font-mono text-xs">{r.ref_id}</td>
                        <td className="px-4 py-2.5">{r.scheme_id}</td>
                        <td className="px-4 py-2.5">{r.state}</td>
                        <td className="px-4 py-2.5 text-slate-500">{r.planted_error}</td>
                        <td className="px-4 py-2.5 font-medium text-amber-700">{r.detected_category}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}
