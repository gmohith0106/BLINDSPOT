"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { Shield, ArrowRight, FileSearch, ScanText, ShieldAlert, FileCheck2 } from "lucide-react";
import { Scroll3DBackground } from "@/components/Scroll3DBackground";

const FEATURES = [
  {
    icon: FileSearch,
    title: "Check Requirements",
    desc: "Compare applicant details against configurable sample scheme rules.",
  },
  {
    icon: ScanText,
    title: "Extract Documents",
    desc: "Upload PDF or image records to extract text and cross-verify fields.",
  },
  {
    icon: ShieldAlert,
    title: "Detect Patterns",
    desc: "Analyze 1,000+ synthetic records with Scikit-learn to surface systemic errors.",
  },
  {
    icon: FileCheck2,
    title: "Get Guidance",
    desc: "Generate plain-language investigation reports with practical verification steps.",
  },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen flex flex-col bg-transparent text-[#F4FFF9] overflow-hidden relative">
      {/* Top Navbar */}
      <header className="border-b border-white/10 bg-[#071C1B]/50 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5 font-bold text-lg text-white">
            <div className="w-8 h-8 rounded-lg bg-[#2d6a4f] flex items-center justify-center text-white">
              <Shield className="w-5 h-5" />
            </div>
            <span>BLINDSPOT</span>
          </div>
          <nav className="hidden md:flex items-center gap-6 text-sm text-white/85">
            <Link href="/dashboard" className="hover:text-[#74c69d] transition-colors">
              Dashboard
            </Link>
            <Link href="/schemes" className="hover:text-[#74c69d] transition-colors">
              Explore schemes
            </Link>
            <Link href="/about" className="hover:text-[#74c69d] transition-colors">
              Our approach
            </Link>
            <Link
              href="/login"
              className="px-4 py-2 rounded-lg bg-[#2d6a4f] hover:bg-[#24583f] text-white font-semibold transition-colors"
            >
              Sign In
            </Link>
          </nav>
        </div>
      </header>

      {/* Hero Section */}
      <main className="flex-1 relative">
        {/* Subtle animated background particles */}
        <div className="absolute inset-0 pointer-events-none overflow-hidden">
          {[...Array(6)].map((_, i) => (
            <motion.div
              key={i}
              className="absolute w-64 h-64 rounded-full bg-teal-500/10 blur-3xl"
              initial={{ x: (i * 220) % 900, y: (i * 140) % 500, opacity: 0.3 }}
              animate={{
                y: [((i * 140) % 500), ((i * 140) % 500) - 30, ((i * 140) % 500)],
                opacity: [0.25, 0.45, 0.25],
              }}
              transition={{ duration: 6 + i, repeat: Infinity, ease: "easeInOut" }}
            />
          ))}
        </div>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-20 pb-16 relative z-10">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="max-w-3xl"
          >
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#74c69d]/15 text-[#74c69d] text-xs font-semibold mb-6">
              BENEFITS SHOULD REACH EVERYONE
            </span>
            <h1 className="text-4xl sm:text-6xl font-bold tracking-tight leading-tight text-white">
              A benefit should reach the person it was{" "}
              <span className="text-[#74c69d]">
                created for.
              </span>
            </h1>
            <p className="mt-6 text-lg text-white/85 leading-relaxed">
              Explore public support, make sense of requirements, and get clear guidance on what to check next.
            </p>

            <div className="mt-8 flex flex-wrap gap-4">
              <Link
                href="/schemes"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-[#2d6a4f] hover:bg-[#24583f] text-white font-semibold transition-all shadow-sm"
              >
                Explore support areas
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-white/10 hover:bg-white/20 text-white backdrop-blur-md font-semibold transition-all"
              >
                Open Analytics Dashboard
              </Link>
            </div>
          </motion.div>

          {/* 4-Step Feature Cards with 3D Scroll Reveal */}
          <div className="mt-20 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5" style={{ perspective: "1000px" }}>
            {FEATURES.map((f, idx) => {
              const Icon = f.icon;
              return (
                <motion.div
                  key={f.title}
                  initial={{ opacity: 0, y: 24, rotateX: 12 }}
                  whileInView={{ opacity: 1, y: 0, rotateX: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ delay: 0.1 + idx * 0.08, duration: 0.45 }}
                  whileHover={{ y: -6, rotateX: 2 }}
                  className="p-6 rounded-2xl bg-white border border-[#e3ebe5] hover:border-[#2d6a4f]/50 transition-all shadow-sm"
                >
                  <div className="w-10 h-10 rounded-xl bg-[#eaf5ec] flex items-center justify-center text-[#2d6a4f] mb-4">
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="font-semibold text-[#172b22] text-lg">{f.title}</h3>
                  <p className="mt-2 text-sm text-[#64776c] leading-relaxed">{f.desc}</p>
                </motion.div>
              );
            })}
          </div>
        </div>
      </main>

      <footer className="border-t border-navy-800 py-6 px-4 text-center text-xs text-slate-500">
        BLINDSPOT • Making potential welfare exclusion visible.
      </footer>
    </div>
  );
}
