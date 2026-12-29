import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "BLINDSPOT | Making potential welfare exclusion visible",
  description: "AI-Assisted Government Benefit Investigation & Exclusion Detection Platform (Synthetic Demo)",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
