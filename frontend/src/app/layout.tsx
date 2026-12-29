import type { Metadata } from "next";
import "./globals.css";
import { GlobalAIAssistant } from "@/components/GlobalAIAssistant";
import { GlobalBackground } from "@/components/GlobalBackground";

export const metadata: Metadata = {
  title: "BLINDSPOT | Making potential welfare exclusion visible",
  description: "AI-Assisted Government Benefit Investigation & Exclusion Detection Platform",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="antialiased relative">
        <GlobalBackground />
        <div className="relative z-10">{children}</div>
        <GlobalAIAssistant />
      </body>
    </html>
  );
}
