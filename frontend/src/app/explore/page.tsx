"use client";

import { AppShell } from "@/components/AppShell";
import { getApiUrl } from "@/lib/api";

export default function ExplorePublicPage() {
  return (
    <AppShell>
      <div className="bg-white rounded-2xl border border-[#e1eae3] overflow-hidden shadow-sm h-[calc(100vh-140px)]">
        <iframe
          src={getApiUrl("/")}
          title="BLINDSPOT Public Explorer & Assistant"
          className="w-full h-full border-0"
        />
      </div>
    </AppShell>
  );
}
