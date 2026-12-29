"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { fetchApi } from "@/lib/api";
import { Upload, Sparkles, Loader2, FileText } from "lucide-react";

interface Scheme {
  id: string;
  name: string;
}

export default function InvestigatePage() {
  const router = useRouter();
  const [schemes, setSchemes] = useState<Scheme[]>([]);
  const [schemeId, setSchemeId] = useState("pm-kisan-sample");
  const [applicantName, setApplicantName] = useState("");
  const [dob, setDob] = useState("");
  const [state, setState] = useState("Andhra Pradesh");
  const [district, setDistrict] = useState("Guntur");
  const [annualIncome, setAnnualIncome] = useState("95000");
  const [landArea, setLandArea] = useState("2.5");
  const [files, setFiles] = useState<File[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    fetchApi<{ items: Scheme[] }>("/api/schemes").then((d) => setSchemes(d.items || [])).catch(() => {});
  }, []);

  const loadRaviDemo = () => {
    setSchemeId("pm-kisan-sample");
    setApplicantName("Ravi Kumar");
    setDob("1985-04-12");
    setState("Andhra Pradesh");
    setDistrict("Guntur");
    setAnnualIncome("95000");
    setLandArea("2.5");
    const demoContent = "Name: Ravi Kumar\nDistrict: Guntur\nKhata Area: 1.8 acres";
    const demoFile = new File([demoContent], "ravi_land_record_khata.txt", { type: "text/plain" });
    setFiles([demoFile]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!applicantName.trim()) {
      setError("Please enter the applicant's full name.");
      return;
    }
    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append("scheme_id", schemeId);
      formData.append("applicant_name", applicantName);
      if (dob) formData.append("dob", dob);
      formData.append("state", state);
      formData.append("district", district);
      if (annualIncome) formData.append("annual_income", annualIncome);
      if (landArea) formData.append("land_area_acres", landArea);
      files.forEach((f) => formData.append("files", f));

      const res = await fetchApi<{ ref_id: string }>("/api/investigate", {
        method: "POST",
        body: formData,
      });
      router.push(`/reports/${res.ref_id}`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to run investigation.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell>
      <div className="max-w-3xl space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-navy-900">Application Investigator</h1>
            <p className="text-sm text-slate-500">
              Check an application for missing documents or data mismatches before submission.
            </p>
          </div>
          <button
            type="button"
            onClick={loadRaviDemo}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-cyan-50 text-cyan-800 border border-cyan-200 hover:bg-cyan-100 text-sm font-semibold transition-colors"
          >
            <Sparkles className="w-4 h-4" />
            Load Ravi Demo Scenario
          </button>
        </div>

        <form onSubmit={handleSubmit} className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-5">
          {error && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase mb-1.5">
                Select Sample Scheme
              </label>
              <select
                value={schemeId}
                onChange={(e) => setSchemeId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:ring-2 focus:ring-teal-500 outline-none"
              >
                {schemes.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase mb-1.5">
                Applicant Name (Fictional)
              </label>
              <input
                type="text"
                value={applicantName}
                onChange={(e) => setApplicantName(e.target.value)}
                placeholder="e.g., Ravi Kumar"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:ring-2 focus:ring-teal-500 outline-none"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase mb-1.5">
                Date of Birth
              </label>
              <input
                type="date"
                value={dob}
                onChange={(e) => setDob(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:ring-2 focus:ring-teal-500 outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase mb-1.5">
                State
              </label>
              <input
                type="text"
                value={state}
                onChange={(e) => setState(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:ring-2 focus:ring-teal-500 outline-none"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase mb-1.5">
                District
              </label>
              <input
                type="text"
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:ring-2 focus:ring-teal-500 outline-none"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase mb-1.5">
                Annual Income (INR)
              </label>
              <input
                type="number"
                value={annualIncome}
                onChange={(e) => setAnnualIncome(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:ring-2 focus:ring-teal-500 outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase mb-1.5">
                Land Area (Acres)
              </label>
              <input
                type="number"
                step="0.1"
                value={landArea}
                onChange={(e) => setLandArea(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:ring-2 focus:ring-teal-500 outline-none"
              />
            </div>
          </div>

          {/* File Upload */}
          <div>
            <label className="block text-xs font-semibold text-slate-600 uppercase mb-1.5">
              Supporting Documents (PDF, JPG, PNG, TXT)
            </label>
            <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 rounded-2xl p-6 cursor-pointer hover:border-teal-500 hover:bg-teal-50/30 transition-colors">
              <Upload className="w-8 h-8 text-teal-500 mb-2" />
              <span className="text-sm font-medium text-slate-700">
                Click to select files or drag & drop
              </span>
              <span className="text-xs text-slate-400 mt-1">
                No sensitive Aadhaar or bank details required
              </span>
              <input
                type="file"
                multiple
                accept=".pdf,.jpg,.jpeg,.png,.txt"
                onChange={(e) => setFiles(Array.from(e.target.files || []))}
                className="hidden"
              />
            </label>

            {files.length > 0 && (
              <div className="mt-3 space-y-1.5">
                {files.map((f, i) => (
                  <div key={i} className="flex items-center gap-2 text-xs text-slate-700 bg-slate-100 px-3 py-2 rounded-lg">
                    <FileText className="w-4 h-4 text-teal-600" />
                    <span>{f.name}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 rounded-xl bg-navy-900 hover:bg-navy-800 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Running Deterministic Rule Engine...
              </>
            ) : (
              "Start Investigation"
            )}
          </button>
        </form>
      </div>
    </AppShell>
  );
}
