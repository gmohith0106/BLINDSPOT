"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { AppShell } from "@/components/AppShell";
import { fetchApi } from "@/lib/api";
import { GraduationCap, Users, Sprout, Bell, ExternalLink, Sparkles, CheckCircle2, AlertCircle } from "lucide-react";

interface Recommendation {
  scheme_id: string;
  name: string;
  category: string;
  sub_category: string;
  department: string;
  summary: string;
  eligibility_status: string;
  similarity_score: number;
  matched_attributes: string[];
  unverified_fields: string[];
  required_documents: string[];
  official_url: string;
  last_verified: string;
}

const CATEGORIES = [
  { id: "Student", label: "Student", sub: "Scholarships & education", icon: GraduationCap },
  { id: "Citizen", label: "Citizen", sub: "Public welfare schemes", icon: Users },
  { id: "Farmer", label: "Farmer", sub: "Agriculture & subsidies", icon: Sprout },
];

export default function RecommendationsPage() {
  const [category, setCategory] = useState("Student");
  const [age, setAge] = useState("20");
  const [state, setState] = useState("Andhra Pradesh");
  const [district, setDistrict] = useState("Guntur");
  const [income, setIncome] = useState("120000");
  const [extraField, setExtraField] = useState("Undergraduate");
  const [recs, setRecs] = useState<Recommendation[]>([]);
  const [emailAlerts, setEmailAlerts] = useState(true);
  const [loading, setLoading] = useState(false);

  const loadRecommendations = async (cat = category) => {
    setLoading(true);
    try {
      const res = await fetchApi<{ recommendations: Recommendation[] }>("/api/profile/update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "citizen@blindspot.local",
          category: cat,
          profile: {
            age: age ? Number(age) : null,
            state,
            district,
            annual_income: income ? Number(income) : null,
            education_level: cat === "Student" ? extraField : undefined,
            occupation: cat === "Citizen" ? extraField : undefined,
            crop_type: cat === "Farmer" ? extraField : undefined,
          },
        }),
      });
      setRecs(res.recommendations || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRecommendations("Student");
  }, []);

  const toggleAlerts = async () => {
    const next = !emailAlerts;
    setEmailAlerts(next);
    await fetchApi("/api/notifications/preferences", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "citizen@blindspot.local", email_enabled: next, categories: [category] }),
    });
  };

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[#172b22]">Personalised Scheme Intelligence</h1>
            <p className="text-sm text-[#64776c]">
              Select your category and profile details for hybrid ML + rule-based scheme matching.
            </p>
          </div>
          <button
            onClick={toggleAlerts}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold border transition-colors ${
              emailAlerts
                ? "bg-[#eaf5ec] text-[#2d6a4f] border-[#d8f3dc]"
                : "bg-white text-[#718077] border-[#e1eae3]"
            }`}
          >
            <Bell className="w-4 h-4" />
            Email Alerts: {emailAlerts ? "Enabled" : "Paused"}
          </button>
        </div>

        {/* Category Selector */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {CATEGORIES.map((c) => {
            const Icon = c.icon;
            const active = category === c.id;
            return (
              <button
                key={c.id}
                onClick={() => {
                  setCategory(c.id);
                  loadRecommendations(c.id);
                }}
                className={`p-4 rounded-2xl border text-left transition-all flex items-center gap-3.5 ${
                  active
                    ? "bg-[#eaf5ec] border-[#2d6a4f] shadow-sm"
                    : "bg-white border-[#e1eae3] hover:border-[#95d5b2]"
                }`}
              >
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${active ? "bg-[#2d6a4f] text-white" : "bg-[#f6f9f7] text-[#2d6a4f]"}`}>
                  <Icon className="w-5 h-5" />
                </div>
                <div>
                  <p className="font-bold text-sm text-[#172b22]">{c.label}</p>
                  <p className="text-xs text-[#64776c]">{c.sub}</p>
                </div>
              </button>
            );
          })}
        </div>

        {/* Profile Form */}
        <div className="bg-white p-5 rounded-2xl border border-[#e1eae3] shadow-sm grid grid-cols-1 sm:grid-cols-5 gap-3 items-end">
          <div>
            <label className="block text-[11px] font-semibold text-[#52665a] mb-1">Age</label>
            <input value={age} onChange={(e) => setAge(e.target.value)} type="number" className="w-full px-3 py-2 rounded-xl border border-[#dce6de] text-sm" />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[#52665a] mb-1">State</label>
            <input value={state} onChange={(e) => setState(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#dce6de] text-sm" />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[#52665a] mb-1">Annual Income (₹)</label>
            <input value={income} onChange={(e) => setIncome(e.target.value)} type="number" className="w-full px-3 py-2 rounded-xl border border-[#dce6de] text-sm" />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[#52665a] mb-1">
              {category === "Student" ? "Education Level" : category === "Farmer" ? "Crop Type" : "Occupation"}
            </label>
            <input value={extraField} onChange={(e) => setExtraField(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#dce6de] text-sm" />
          </div>
          <button
            onClick={() => loadRecommendations(category)}
            disabled={loading}
            className="py-2.5 px-4 rounded-xl bg-[#2d6a4f] hover:bg-[#24583f] text-white font-semibold text-sm flex items-center justify-center gap-1.5"
          >
            <Sparkles className="w-4 h-4" />
            {loading ? "Analyzing..." : "Update Matches"}
          </button>
        </div>

        {/* Recommendations */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {recs.map((r, i) => (
            <motion.div
              key={r.scheme_id}
              initial={{ opacity: 0, y: 16, rotateX: 8 }}
              whileInView={{ opacity: 1, y: 0, rotateX: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.35, delay: i * 0.06 }}
              className="bg-white p-5 rounded-2xl border border-[#e1eae3] shadow-sm space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#eaf5ec] text-[#2d6a4f]">
                    {r.sub_category}
                  </span>
                  <h3 className="font-bold text-base text-[#172b22] mt-1.5">{r.name}</h3>
                </div>
                <span
                  className={`text-xs font-semibold px-2.5 py-1 rounded-full shrink-0 flex items-center gap-1 ${
                    r.eligibility_status === "Strong Match"
                      ? "bg-[#eaf5ec] text-[#2d6a4f]"
                      : "bg-amber-50 text-amber-700"
                  }`}
                >
                  {r.eligibility_status === "Strong Match" ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertCircle className="w-3.5 h-3.5" />}
                  {r.eligibility_status}
                </span>
              </div>

              <p className="text-xs text-[#64776c]">{r.summary}</p>

              <div className="text-[11px] text-[#52665a] space-y-1 bg-[#f6f9f7] p-3 rounded-xl">
                <p><strong>Matched:</strong> {r.matched_attributes.join(", ") || "None"}</p>
                {r.unverified_fields.length > 0 && (
                  <p className="text-amber-700"><strong>Needs verification:</strong> {r.unverified_fields.join(", ")}</p>
                )}
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-[#eff3f0] text-xs">
                <span className="text-[#718077]">Verified: {r.last_verified}</span>
                <a
                  href={r.official_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-[#2d6a4f] hover:underline"
                >
                  Official Portal <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </AppShell>
  );
}
