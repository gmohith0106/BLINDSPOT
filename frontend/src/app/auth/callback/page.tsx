"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { fetchApi } from "@/lib/api";
import { Loader2 } from "lucide-react";

function decodeJwtPayload(token: string): Record<string, unknown> {
  const base64Url = token.split(".")[1];
  const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
  const json = decodeURIComponent(
    atob(base64)
      .split("")
      .map((c) => "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2))
      .join("")
  );
  return JSON.parse(json);
}

export default function AuthCallbackPage() {
  const router = useRouter();
  const [error, setError] = useState("");

  useEffect(() => {
    const handleCallback = async () => {
      try {
        const hash = window.location.hash.substring(1);
        const params = new URLSearchParams(hash);
        const accessToken = params.get("access_token");

        if (!accessToken) {
          setError("Missing OAuth access token. Please try signing in again.");
          return;
        }

        const payload = decodeJwtPayload(accessToken);
        const meta = (payload.user_metadata as Record<string, string>) || {};
        const email = (payload.email as string) || meta.email || "";
        const name = meta.full_name || meta.name || email.split("@")[0] || "User";
        const avatar = meta.avatar_url || "";
        const category = localStorage.getItem("blindspot_pending_category") || "Student";

        await fetchApi("/api/profile/category", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, category }),
        });

        localStorage.setItem("blindspot_token", accessToken);
        localStorage.setItem("blindspot_user", JSON.stringify({ email, name, avatar, category, role: "citizen" }));
        localStorage.removeItem("blindspot_pending_category");
        router.push("/dashboard");
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Google OAuth callback failed.");
      }
    };

    handleCallback();
  }, [router]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-transparent text-[#F4FFF9] p-4">
      <div className="bg-white/10 backdrop-blur-md rounded-2xl p-8 max-w-md w-full text-center space-y-3">
        {error ? (
          <>
            <p className="text-sm text-red-300">{error}</p>
            <button
              type="button"
              onClick={() => router.push("/login")}
              className="px-4 py-2 rounded-xl bg-[#2d6a4f] text-white text-sm font-semibold"
            >
              Back to Sign In
            </button>
          </>
        ) : (
          <>
            <Loader2 className="w-7 h-7 animate-spin mx-auto text-[#74c69d]" />
            <p className="text-sm font-medium">Completing Google sign-in...</p>
          </>
        )}
      </div>
    </div>
  );
}
