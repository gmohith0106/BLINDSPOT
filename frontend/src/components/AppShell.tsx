"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  LayoutDashboard,
  Compass,
  FileSearch,
  ScanText,
  FileCheck2,
  ShieldAlert,
  BarChart3,
  Info,
  Shield,
  Menu,
  X,
  User,
  ChevronDown,
  LogOut,
} from "lucide-react";
import { useEffect, useState } from "react";
import { fetchApi } from "@/lib/api";

const NAV_ITEMS = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/investigate", label: "Application Investigator", icon: FileSearch },
  { href: "/documents", label: "Document Analysis", icon: ScanText },
  { href: "/reports", label: "Investigation Report", icon: FileCheck2 },
  { href: "/detector", label: "Blindspot Detector", icon: ShieldAlert },
  { href: "/analytics", label: "Dataset Analytics", icon: BarChart3 },
  { href: "/about", label: "About & Methodology", icon: Info },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [user, setUser] = useState<{ name?: string; email?: string; category?: string } | null>(null);

  useEffect(() => {
    const syncUser = () => {
      try {
        const raw = localStorage.getItem("blindspot_user");
        setUser(raw ? JSON.parse(raw) : null);
      } catch {
        setUser(null);
      }
    };
    syncUser();
    window.addEventListener("storage", syncUser);
    return () => window.removeEventListener("storage", syncUser);
  }, [pathname]);

  const handleLogout = async () => {
    try {
      const token = localStorage.getItem("blindspot_token");
      if (token) {
        await fetchApi("/api/auth/logout", {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
        });
      }
    } catch {}
    localStorage.removeItem("blindspot_token");
    localStorage.removeItem("blindspot_user");
    setUser(null);
    setMenuOpen(false);
    router.push("/login");
  };

  const displayName = user?.name?.trim() || user?.email?.split("@")[0] || "";

  return (
    <div className="min-h-screen flex flex-col bg-transparent text-[#172b22]">
      {/* Top Banner */}
      <header className="sticky top-0 z-40 bg-white text-[#172b22] border-b border-[#e1eae3] shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <a href={`${process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"}/#schemes`} className="flex items-center gap-2.5 font-bold text-lg tracking-tight">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-teal-500 to-cyan-400 flex items-center justify-center text-navy-950">
              <Shield className="w-5 h-5" />
            </div>
            <span>BLINDSPOT</span>
          </a>

          <div className="hidden md:flex items-center gap-6 text-sm text-[#52665a]">
            <Link href="/dashboard" className="hover:text-[#2d6a4f] transition-colors">
              Dashboard
            </Link>
            <Link href="/investigate" className="hover:text-[#2d6a4f] transition-colors">
              Investigator
            </Link>
            <Link href="/detector" className="hover:text-[#2d6a4f] transition-colors">
              Systemic Detector
            </Link>
            {user ? (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setMenuOpen(!menuOpen)}
                  className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#eaf5ec] hover:bg-[#d8f3dc] text-[#2d6a4f] font-semibold text-sm transition-colors"
                >
                  <User className="w-4 h-4" />
                  <span>{displayName}</span>
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>
                {menuOpen && (
                  <div className="absolute right-0 mt-2 w-52 bg-white border border-[#e1eae3] rounded-xl shadow-lg py-1.5 z-50 text-xs text-[#172b22]">
                    <div className="px-3.5 py-2 border-b border-[#eff3f0]">
                      <p className="font-semibold">{displayName}</p>
                      <p className="text-[#718077] truncate">{user.email}</p>
                    </div>
                    <Link href="/dashboard" onClick={() => setMenuOpen(false)} className="block px-3.5 py-2 hover:bg-[#f6f9f7]">
                      My Profile
                    </Link>
                    <Link href="/login" onClick={() => setMenuOpen(false)} className="block px-3.5 py-2 hover:bg-[#f6f9f7]">
                      My Category ({user.category || "Student"})
                    </Link>
                    <Link href="/dashboard" onClick={() => setMenuOpen(false)} className="block px-3.5 py-2 hover:bg-[#f6f9f7]">
                      Notification Settings
                    </Link>
                    <Link href="/about" onClick={() => setMenuOpen(false)} className="block px-3.5 py-2 hover:bg-[#f6f9f7]">
                      Account Settings
                    </Link>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="w-full text-left px-3.5 py-2 text-red-700 hover:bg-red-50 flex items-center gap-2 border-t border-[#eff3f0] mt-1"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      Logout
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <Link href="/login" className="hover:text-[#2d6a4f] transition-colors font-semibold">
                Sign In
              </Link>
            )}
          </div>

          <button
            onClick={() => setMobileOpen(!mobileOpen)}
            className="md:hidden p-2 rounded-lg hover:bg-navy-800"
            aria-label="Toggle menu"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </header>

      <div className="flex-1 flex max-w-7xl w-full mx-auto">
        {/* Sidebar */}
        <aside
          className={`${mobileOpen ? "block" : "hidden"
            } md:block w-64 shrink-0 bg-white border-r border-slate-200 p-4`}
        >
          <nav className="space-y-1">
            {NAV_ITEMS.map((item) => {
              const active = pathname === item.href || pathname.startsWith(item.href + "/");
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${active
                    ? "bg-[#eaf5ec] text-[#2d6a4f] font-semibold"
                    : "text-[#4f6557] hover:bg-[#f6f9f7] hover:text-[#172b22]"
                    }`}
                >
                  <Icon className={`w-4 h-4 ${active ? "text-[#2d6a4f]" : "text-[#718077]"}`} />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="mt-8 p-3.5 rounded-xl bg-slate-100 border border-slate-200 text-xs text-slate-600 space-y-1.5">
            <p className="font-semibold text-slate-800">Guidance Notice</p>
            <p>
              BLINDSPOT provides verification warnings only and never makes official eligibility decisions.
            </p>
          </div>
        </aside>

        {/* Main Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 overflow-x-hidden">
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
          >
            {children}
          </motion.div>
        </main>
      </div>

      {/* Footer */}
      <footer className="bg-navy-950 text-slate-400 text-xs border-t border-navy-800 py-5 px-4">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <p className="font-medium text-slate-300">
            BLINDSPOT — Making potential welfare exclusion visible.
          </p>
          <p>Independent verification guidance • Confirm details with official sources.</p>
        </div>
      </footer>
    </div>
  );
}
