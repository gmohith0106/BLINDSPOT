"use client";

import { useState } from "react";
import { AppShell } from "@/components/AppShell";
import { fetchApi } from "@/lib/api";
import { Upload, ScanText, Loader2 } from "lucide-react";

interface DocResult {
  filename: string;
  file_type: string;
  extraction_method: string;
  extracted_text: string;
  extracted_fields: Record<string, unknown>;
  doc_category: string;
}

export default function DocumentAnalysisPage() {
  const [result, setResult] = useState<DocResult | null>(null);
  const [loading, setLoading] = useState(false);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLoading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetchApi<DocResult>("/api/documents/analyze", {
        method: "POST",
        body: fd,
      });
      setResult(res);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AppShell>
      <div className="max-w-4xl space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">Document Analysis</h1>
          <p className="text-sm text-slate-500">
            Extract text and structured fields from PDF, JPG, PNG, or TXT documents.
          </p>
        </div>

        <label className="flex flex-col items-center justify-center bg-white border-2 border-dashed border-slate-300 rounded-2xl p-8 cursor-pointer hover:border-teal-500 transition-colors">
          {loading ? (
            <Loader2 className="w-8 h-8 text-teal-500 animate-spin mb-2" />
          ) : (
            <Upload className="w-8 h-8 text-teal-500 mb-2" />
          )}
          <span className="text-sm font-semibold text-slate-700">
            {loading ? "Extracting document..." : "Upload a sample document to inspect"}
          </span>
          <input type="file" accept=".pdf,.jpg,.jpeg,.png,.txt" onChange={handleUpload} className="hidden" />
        </label>

        {result && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-3">
              <div className="flex items-center gap-2 text-navy-900 font-semibold">
                <ScanText className="w-5 h-5 text-teal-500" />
                Extracted Fields
              </div>
              <div className="text-xs text-slate-500">
                Category: <span className="font-semibold text-teal-700">{result.doc_category}</span>
              </div>
              <pre className="bg-slate-50 p-4 rounded-xl text-xs text-slate-700 overflow-x-auto">
                {JSON.stringify(result.extracted_fields, null, 2)}
              </pre>
            </div>

            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-3">
              <div className="font-semibold text-navy-900">Raw Extracted Text</div>
              <pre className="bg-slate-50 p-4 rounded-xl text-xs text-slate-700 whitespace-pre-wrap max-h-64 overflow-y-auto">
                {result.extracted_text || "No text extracted."}
              </pre>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
