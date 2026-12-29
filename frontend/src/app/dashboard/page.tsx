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
  const [loading, setLoading] = useState(true);
  const [resetting, setResetting] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetchApi<DashboardData>("/api/dashboard");
      setData(res);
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
      await load();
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
            <h1 className="text-2xl font-bold">Welcome to BLINDSPOT</h1>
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
              onClick={handleReset}
              disabled={resetting}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-[#f2f8f3] text-[#2d6a4f] text-sm font-medium border border-[#e1eae3] transition-colors"
            >
              <RefreshCw className={`w-4 h-4 ${resetting ? "animate-spin" : ""}`} />
              Reset Sample Data
            </button>
          </div>
        </div>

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
