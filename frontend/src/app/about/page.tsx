"use client";

import { AppShell } from "@/components/AppShell";
import { ShieldCheck, Cpu, Database, Scale } from "lucide-react";

export default function AboutPage() {
  return (
    <AppShell>
      <div className="max-w-4xl space-y-6">
        <div className="bg-[#eaf5ec] border border-[#d8f3dc] text-[#172b22] p-8 rounded-2xl">
          <h1 className="text-2xl font-bold">About & Methodology</h1>
          <p className="text-[#52665a] mt-2 text-sm leading-relaxed">
            BLINDSPOT is an Open Innovation platform designed to make potential welfare exclusion visible before citizens lose access to critical benefits.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="bg-white p-6 rounded-2xl border border-slate-200 space-y-2">
            <ShieldCheck className="w-6 h-6 text-teal-500" />
            <h3 className="font-semibold text-navy-900">Deterministic Rule Engine</h3>
            <p className="text-sm text-slate-600">
              All application checks are executed by a transparent, deterministic rule engine. AI never invents scheme requirements or makes final eligibility decisions.
            </p>
          </div>

          <div className="bg-white p-6 rounded-2xl border border-slate-200 space-y-2">
            <Cpu className="w-6 h-6 text-cyan-500" />
            <h3 className="font-semibold text-navy-900">ML Anomaly Detection</h3>
            <p className="text-sm text-slate-600">
              Module B combines deterministic checks with Scikit-learn IsolationForest to surface systemic data-quality issues across 1,000+ synthetic records.
            </p>
          </div>

          <div className="bg-white p-6 rounded-2xl border border-slate-200 space-y-2">
            <Database className="w-6 h-6 text-navy-700" />
            <h3 className="font-semibold text-navy-900">Privacy-First Architecture</h3>
            <p className="text-sm text-slate-600">
              Designed to run without collecting sensitive personal identifiers such as Aadhaar numbers or bank credentials.
            </p>
          </div>

          <div className="bg-white p-6 rounded-2xl border border-slate-200 space-y-2">
            <Scale className="w-6 h-6 text-amber-500" />
            <h3 className="font-semibold text-navy-900">Human Verification First</h3>
            <p className="text-sm text-slate-600">
              Every flagged mismatch is presented as a verification aid with clear evidence and next steps.
            </p>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
