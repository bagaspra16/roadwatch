import { Suspense } from "react";
import type { Metadata, Viewport } from "next";
import "./globals.css";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

export const metadata: Metadata = {
  title: {
    default: "ROADWATCH — Road Intelligence & Public Accountability",
    template: "%s | ROADWATCH",
  },
  description:
    "Anonymous citizen road-damage reporting, AI visual triage, public hazard mapping, official SP4N-LAPOR! escalation, and 30/60/90-day repair verification.",
};

export const viewport: Viewport = {
  themeColor: "#111214",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-[#f2f2f4] text-[#111214]">
        <a href="#main-content" className="skip-link">
          Skip to main content
        </a>
        <Suspense
          fallback={
            <header className="w-full px-3 sm:px-6 pt-3 pb-2 h-[64px]" />
          }
        >
          <SiteHeader />
        </Suspense>
        <main id="main-content" tabIndex={-1} className="flex-1">
          {children}
        </main>
        <SiteFooter />
      </body>
    </html>
  );
}
