"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { AnimatedCounter } from "@/components/AnimatedCounter";
import { fetchApi } from "@/lib/api";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import { ArrowRight, RefreshCw } from "lucide-react";

interface DashboardData {
  total_applications_analysed: number;
  potential_inconsistencies: number;
  precision_score: number;
  recall_score: number;
  false_positive_rate: number;
  category_breakdown: { category: string; count: number }[];
  trend: { date: string; total: number; issues: number }[];
}

const COLORS = ["#14B8A6", "#22D3EE", "#0F172A", "#64748B", "#F59E0B"];

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [recs, setRecs] = useState<{ scheme_id: string; name: string; eligibility_status: string; official_url: string; summary: string }[]>([]);
  const [userCategory, setUserCategory] = useState<string>("Student");
  const [userName, setUserName] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [resetting, setResetting] = useState(false);
  const [showResetModal, setShowResetModal] = useState(false);
  const [resetMessage, setResetMessage] = useState("");

  const load = async () => {
    setLoading(true);
    try {
      const saved = typeof window !== "undefined" ? localStorage.getItem("blindspot_user") : null;
      const parsed = saved ? JSON.parse(saved) : null;
      const cat = parsed?.category || "Student";
      const email = parsed?.email || "citizen@blindspot.local";
      setUserCategory(cat);
      setUserName(parsed?.name?.trim() || "");

      const [res, recRes] = await Promise.all([
        fetchApi<DashboardData>(`/api/dashboard?category=${encodeURIComponent(cat)}`),
        fetchApi<{ items: { scheme_id: string; name: string; eligibility_status: string; official_url: string; summary: string }[] }>(
          `/api/recommendations?email=${encodeURIComponent(email)}&category=${encodeURIComponent(cat)}`
        ),
      ]);
      setData(res);
      setRecs(recRes.items || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleReset = async () => {
    setResetting(true);
    try {
      await fetchApi("/api/demo/reset", { method: "POST" });
      setShowResetModal(false);
      await load();
      setResetMessage("Sample data successfully reset.");
      setTimeout(() => setResetMessage(""), 4000);
    } finally {
      setResetting(false);
    }
  };

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Welcome Banner */}
        <div className="rounded-2xl bg-[#eaf5ec] border border-[#d8f3dc] text-[#172b22] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
          <div>
            <h1 className="text-2xl font-bold">
              {userName ? `Hello, ${userName}! 👋` : "Welcome to BLINDSPOT"}
            </h1>
            <p className="text-[#52665a] text-sm mt-1">
              Investigate applications, detect systemic blindspots, and monitor data quality.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/investigate"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#2d6a4f] hover:bg-[#24583f] text-white font-semibold text-sm transition-colors"
            >
              Investigate Application <ArrowRight className="w-4 h-4" />
            </Link>
            <button
              onClick={() => setShowResetModal(true)}
              disabled={resetting}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-[#f2f8f3] text-[#2d6a4f] text-sm font-medium border border-[#e1eae3] transition-colors"
            >
              <RefreshCw className={`w-4 h-4 ${resetting ? "animate-spin" : ""}`} />
              Reset Sample Data
            </button>
          </div>
        </div>

        {resetMessage && (
          <div className="p-3.5 rounded-xl bg-[#eaf5ec] border border-[#d8f3dc] text-[#2d6a4f] text-sm font-medium">
            {resetMessage}
          </div>
        )}

        {showResetModal && (
          <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl border border-[#e1eae3] max-w-md w-full p-6 shadow-xl space-y-4">
              <h2 className="text-lg font-bold text-[#172b22]">Reset Entire Sample Environment?</h2>
              <p className="text-sm text-[#64776c]">
                This will clear all sample applications, investigation records, demo reports, ML predictions, sample analytics and generated demo results.
              </p>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowResetModal(false)}
                  className="px-4 py-2 rounded-xl border border-[#e1eae3] text-sm font-medium text-[#52665a] hover:bg-[#f6f9f7]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleReset}
                  disabled={resetting}
                  className="px-4 py-2 rounded-xl bg-[#2d6a4f] hover:bg-[#24583f] text-white text-sm font-semibold disabled:opacity-60"
                >
                  {resetting ? "Resetting..." : "Confirm Reset"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
            <p className="text-xs font-medium text-slate-500 uppercase">Applications Analysed</p>
            <p className="text-3xl font-bold text-navy-900 mt-2">
              {loading || !data ? "—" : <AnimatedCounter value={data.total_applications_analysed} />}
            </p>
          </div>
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
            <p className="text-xs font-medium text-slate-500 uppercase">Potential Inconsistencies</p>
            <p className="text-3xl font-bold text-amber-600 mt-2">
              {loading || !data ? "—" : <AnimatedCounter value={data.potential_inconsistencies} />}
            </p>
          </div>
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
            <p className="text-xs font-medium text-slate-500 uppercase">Detection Precision</p>
            <p className="text-3xl font-bold text-teal-600 mt-2">
              {loading || !data ? "—" : <AnimatedCounter value={data.precision_score * 100} decimals={1} suffix="%" />}
            </p>
          </div>
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
            <p className="text-xs font-medium text-slate-500 uppercase">Detection Recall</p>
            <p className="text-3xl font-bold text-cyan-600 mt-2">
              {loading || !data ? "—" : <AnimatedCounter value={data.recall_score * 100} decimals={1} suffix="%" />}
            </p>
          </div>
        </div>

        {/* Automatic Personalised Recommendations */}
        {recs.length > 0 && (
          <div className="bg-white p-6 rounded-2xl border border-[#e1eae3] shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-[#172b22]">
                  Recommended Schemes for {userCategory}
                </h2>
                <p className="text-xs text-[#64776c]">
                  Automatically matched from your saved category and profile.
                </p>
              </div>
              <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-[#eaf5ec] text-[#2d6a4f]">
                {userCategory}
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {recs.slice(0, 3).map((r) => (
                <div key={r.scheme_id} className="p-4 rounded-xl border border-[#e1eae3] bg-[#f6f9f7] flex flex-col justify-between gap-3">
                  <div>
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#eaf5ec] text-[#2d6a4f]">
                      {r.eligibility_status}
                    </span>
                    <h3 className="font-semibold text-sm text-[#172b22] mt-2">{r.name}</h3>
                    <p className="text-xs text-[#64776c] mt-1">{r.summary}</p>
                  </div>
                  <a href={r.official_url} target="_blank" rel="noopener noreferrer" className="text-xs font-semibold text-[#2d6a4f] hover:underline">
                    Official Portal →
                  </a>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Charts */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
            <h2 className="text-base font-semibold text-navy-900 mb-4">Application & Issue Trends</h2>
            <div className="h-64">
              {data && data.trend.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.trend}>
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Area type="monotone" dataKey="total" stroke="#0B1426" fill="#0B1426" fillOpacity={0.12} name="Total" />
                    <Area type="monotone" dataKey="issues" stroke="#14B8A6" fill="#14B8A6" fillOpacity={0.25} name="Issues" />
                  </AreaChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-sm text-slate-400">Loading chart...</div>
              )}
            </div>
          </div>

          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
            <h2 className="text-base font-semibold text-navy-900 mb-4">Error Categories</h2>
            <div className="h-64">
              {data && data.category_breakdown.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={data.category_breakdown}
                      dataKey="count"
                      nameKey="category"
                      innerRadius={48}
                      outerRadius={78}
                      paddingAngle={3}
                    >
                      {data.category_breakdown.map((_, idx) => (
                        <Cell key={idx} fill={COLORS[idx % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-sm text-slate-400">Loading chart...</div>
              )}
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
