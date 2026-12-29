"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { motion } from "framer-motion";
import { fetchApi } from "@/lib/api";
import { supabase } from "@/lib/supabase";
import { Shield, Loader2, GraduationCap, Users, Sprout, ArrowRight } from "lucide-react";

const CATEGORIES = [
  { id: "Student", label: "Student", desc: "Scholarships & education support", icon: GraduationCap },
  { id: "Citizen", label: "Citizen", desc: "Public welfare & household schemes", icon: Users },
  { id: "Farmer", label: "Farmer", desc: "Agriculture, crops & subsidies", icon: Sprout },
];

export default function LoginPage() {
  const router = useRouter();
  const [step, setStep] = useState<"category" | "auth">("category");
  const [category, setCategory] = useState("Student");
  const [isRegister, setIsRegister] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const endpoint = isRegister ? "/api/auth/register" : "/api/auth/login";
      const res = await fetchApi<{ token: string; user: { email: string; name: string; role: string; category?: string } }>(
        endpoint,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, password, name, category }),
        }
      );
      await fetchApi("/api/profile/category", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, category }),
      });
      localStorage.setItem("blindspot_token", res.token);
      localStorage.setItem("blindspot_user", JSON.stringify({ ...res.user, category }));
      router.push("/dashboard");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#f6f9f7] text-[#172b22]">
      <header className="h-16 bg-white border-b border-[#e1eae3] px-6 flex items-center justify-between">
        <Link href="/dashboard" className="flex items-center gap-2.5 font-bold text-lg">
          <div className="w-8 h-8 rounded-lg bg-[#2d6a4f] text-white flex items-center justify-center">
            <Shield className="w-5 h-5" />
          </div>
          <span>BLINDSPOT</span>
        </Link>
        <Link href="/dashboard" className="text-sm text-[#2d6a4f] hover:underline">
          ← Back to Dashboard
        </Link>
      </header>

      <main className="flex-1 flex items-center justify-center p-4">
        {step === "category" ? (
          <div className="w-full max-w-3xl space-y-6 text-center" style={{ perspective: "1000px" }}>
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-[#2d6a4f]">
                Step 1 of 2
              </span>
              <h1 className="text-3xl font-bold mt-1">Select your category</h1>
              <p className="text-sm text-[#64776c] mt-1">
                Your category personalises your dashboard and scheme recommendations automatically.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
              {CATEGORIES.map((c) => {
                const Icon = c.icon;
                const active = category === c.id;
                return (
                  <motion.button
                    key={c.id}
                    type="button"
                    whileHover={{ y: -6, rotateX: 4 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => setCategory(c.id)}
                    className={`p-6 rounded-2xl border text-left transition-all flex flex-col items-start gap-3 ${
                      active
                        ? "bg-[#eaf5ec] border-[#2d6a4f] shadow-md"
                        : "bg-white border-[#e1eae3] hover:border-[#95d5b2]"
                    }`}
                  >
                    <div
                      className={`w-12 h-12 rounded-2xl flex items-center justify-center ${
                        active ? "bg-[#2d6a4f] text-white" : "bg-[#eaf5ec] text-[#2d6a4f]"
                      }`}
                    >
                      <Icon className="w-6 h-6" />
                    </div>
                    <div>
                      <h3 className="font-bold text-lg text-[#172b22]">{c.label}</h3>
                      <p className="text-xs text-[#64776c] mt-1">{c.desc}</p>
                    </div>
                  </motion.button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setStep("auth")}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#2d6a4f] hover:bg-[#24583f] text-white font-semibold text-sm transition-colors"
            >
              Continue as {category} <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="w-full max-w-md bg-white border border-[#e1eae3] rounded-2xl p-7 shadow-sm space-y-4"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#2d6a4f]">
                {category} Account
              </span>
              <button
                type="button"
                onClick={() => setStep("category")}
                className="text-xs text-[#2d6a4f] underline"
              >
                Change category
              </button>
            </div>

            <div>
              <h1 className="text-2xl font-bold">
                {isRegister ? "Create an account" : "Welcome back"}
              </h1>
              <p className="text-xs text-[#718077] mt-1">
                Sign in with your Gmail address to view your personalised {category.toLowerCase()} schemes.
              </p>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs">
                {error}
              </div>
            )}

            {isRegister && (
              <div>
                <label className="block text-xs font-semibold text-[#52665a] mb-1">Full Name</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your name"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#dce6de] text-sm outline-none focus:border-[#2d6a4f]"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[#52665a] mb-1">Gmail / Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@gmail.com"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#dce6de] text-sm outline-none focus:border-[#2d6a4f]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#52665a] mb-1">Password</label>
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#dce6de] text-sm outline-none focus:border-[#2d6a4f]"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-xl bg-[#2d6a4f] hover:bg-[#24583f] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              {isRegister ? "Create Account" : "Sign In"}
            </button>

            <div className="relative flex items-center py-1">
              <div className="flex-grow border-t border-[#e1eae3]" />
              <span className="mx-3 text-[11px] uppercase text-[#718077]">or</span>
              <div className="flex-grow border-t border-[#e1eae3]" />
            </div>

            <button
              type="button"
              onClick={async () => {
                if (!supabase) {
                  setError("Configure NEXT_PUBLIC_SUPABASE_URL in .env.local to use Continue with Google.");
                  return;
                }
                localStorage.setItem("blindspot_pending_category", category);
                const { error: oauthErr } = await supabase.auth.signInWithOAuth({
                  provider: "google",
                  options: {
                    redirectTo: `${window.location.origin}/auth/callback`,
                  },
                });
                if (oauthErr) setError(oauthErr.message);
              }}
              className="w-full py-2.5 rounded-xl bg-white hover:bg-[#f6f9f7] text-[#172b22] border border-[#dce6de] font-semibold text-sm flex items-center justify-center gap-2.5 transition-colors"
            >
              Continue with Google
            </button>

            <p className="text-center text-xs text-[#718077] pt-2">
              {isRegister ? "Already have an account?" : "New to BLINDSPOT?"}{" "}
              <button
                type="button"
                onClick={() => {
                  setIsRegister(!isRegister);
                  setError("");
                }}
                className="text-[#2d6a4f] font-semibold underline"
              >
                {isRegister ? "Sign in" : "Create an account"}
              </button>
            </p>
          </form>
        )}
      </main>
    </div>
  );
}
