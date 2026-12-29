"use client";

import { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { fetchApi } from "@/lib/api";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  LineChart,
  Line,
} from "recharts";

interface AnalyticsData {
  category?: string;
  total_applications_analysed: number;
  potential_inconsistencies: number;
  precision_score: number;
  recall_score: number;
  category_breakdown: { category: string; count: number }[];
  trend: { date: string; total: number; issues: number }[];
}

const PIPELINE_INFO: Record<string, { dataset: string; model: string; useCase: string }> = {
  Student: {
    dataset: "student_dataset.csv (9,000 records) + NSP/AICTE",
    model: "Student Scholarship TF-IDF + Eligibility Filter",
    useCase: "Matching scholarships, fee assistance, and identifying missing income certificates for students.",
  },
  Citizen: {
    dataset: "grievance.csv (800 records) + Welfare Catalogue",
    model: "Citizen Welfare TF-IDF + LogisticRegression",
    useCase: "Discovering housing, healthcare, and pension opportunities while detecting address or document gaps.",
  },
  Farmer: {
    dataset: "agriculture_dataset.csv (50 records) + PM-KISAN/PMFBY",
    model: "Farmer Crop & Landholding Hybrid Matcher",
    useCase: "Matching PM-KISAN, crop insurance, and irrigation subsidies while flagging land-record mismatches.",
  },
};

export default function DatasetAnalyticsPage() {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [category, setCategory] = useState("Student");

  useEffect(() => {
    const saved = typeof window !== "undefined" ? localStorage.getItem("blindspot_user") : null;
    const parsed = saved ? JSON.parse(saved) : null;
    const cat = parsed?.category || "Student";
    setCategory(cat);
    fetchApi<AnalyticsData>(`/api/${cat.toLowerCase()}/analytics`)
      .then(setData)
      .catch(() => {});
  }, []);

  const info = PIPELINE_INFO[category] || PIPELINE_INFO.Student;

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[#172b22]">
              {category} Dataset Analytics
            </h1>
            <p className="text-sm text-[#64776c]">
              Isolated {category.toLowerCase()} data pipeline, ML evaluation, and distribution metrics.
            </p>
          </div>
          <span className="text-xs font-bold px-3 py-1.5 rounded-full bg-[#eaf5ec] text-[#2d6a4f] border border-[#d8f3dc]">
            Active Pipeline: {category}
          </span>
        </div>

        {/* Category KPIs */}
        {data && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white p-4 rounded-2xl border border-[#e1eae3]">
              <p className="text-xs text-[#64776c] uppercase">{category} Records</p>
              <p className="text-2xl font-bold text-[#172b22] mt-1">{data.total_applications_analysed.toLocaleString()}</p>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-[#e1eae3]">
              <p className="text-xs text-[#64776c] uppercase">Detected Gaps</p>
              <p className="text-2xl font-bold text-amber-600 mt-1">{data.potential_inconsistencies}</p>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-[#e1eae3]">
              <p className="text-xs text-[#64776c] uppercase">Precision</p>
              <p className="text-2xl font-bold text-[#2d6a4f] mt-1">{(data.precision_score * 100).toFixed(1)}%</p>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-[#e1eae3]">
              <p className="text-xs text-[#64776c] uppercase">Recall</p>
              <p className="text-2xl font-bold text-[#40916c] mt-1">{(data.recall_score * 100).toFixed(1)}%</p>
            </div>
          </div>
        )}

        {/* Charts */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white p-6 rounded-2xl border border-[#e1eae3] shadow-sm">
            <h2 className="text-base font-semibold text-[#172b22] mb-4">{category} Issue Categories</h2>
            <div className="h-72">
              {data ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.category_breakdown}>
                    <XAxis dataKey="category" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#2d6a4f" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-sm text-[#718077]">Loading...</div>
              )}
            </div>
          </div>

          <div className="bg-white p-6 rounded-2xl border border-[#e1eae3] shadow-sm">
            <h2 className="text-base font-semibold text-[#172b22] mb-4">{category} Submission Trend</h2>
            <div className="h-72">
              {data ? (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={data.trend}>
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Line type="monotone" dataKey="issues" stroke="#2d6a4f" strokeWidth={2} />
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-sm text-[#718077]">Loading...</div>
              )}
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
