"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { fetchApi } from "@/lib/api";
import { Search, ArrowRight, FileText } from "lucide-react";

interface Scheme {
  id: string;
  name: string;
  category: string;
  summary: string;
  source: string;
  effective_date: string;
  required_documents: string[];
}

export default function SchemesPage() {
  const [schemes, setSchemes] = useState<Scheme[]>([]);
  const [query, setQuery] = useState("");

  useEffect(() => {
    fetchApi<{ items: Scheme[] }>("/api/schemes").then((d) => setSchemes(d.items || [])).catch(() => {});
  }, []);

  const filtered = schemes.filter(
    (s) =>
      s.name.toLowerCase().includes(query.toLowerCase()) ||
      s.category.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-navy-900">Scheme Explorer</h1>
            <p className="text-sm text-slate-500">
              Configurable sample welfare schemes with source and effective date metadata.
            </p>
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search schemes..."
              className="w-full pl-9 pr-4 py-2 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((s) => (
            <div
              key={s.id}
              className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm hover:shadow-md transition-all flex flex-col justify-between"
            >
              <div>
                <span className="inline-block text-xs font-medium px-2.5 py-1 rounded-full bg-teal-50 text-teal-700 mb-3">
                  {s.category}
                </span>
                <h3 className="text-lg font-semibold text-navy-900">{s.name}</h3>
                <p className="text-sm text-slate-600 mt-1.5">{s.summary}</p>
                <div className="mt-4 space-y-1.5">
                  <p className="text-xs font-semibold text-slate-500 uppercase">Required Documents</p>
                  <ul className="space-y-1">
                    {s.required_documents.map((doc) => (
                      <li key={doc} className="text-xs text-slate-700 flex items-center gap-1.5">
                        <FileText className="w-3.5 h-3.5 text-teal-500" />
                        {doc}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between">
                <span className="text-xs text-slate-400">Effective: {s.effective_date}</span>
                <Link
                  href={`/investigate?scheme=${s.id}`}
                  className="inline-flex items-center gap-1 text-sm font-semibold text-teal-600 hover:text-teal-700"
                >
                  Check <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      </div>
    </AppShell>
  );
}
