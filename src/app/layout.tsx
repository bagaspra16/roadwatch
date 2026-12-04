import { Suspense } from "react";
import type { Metadata, Viewport } from "next";
import { Albert_Sans, Instrument_Serif, Manrope } from "next/font/google";
import "./globals.css";
import { AppShell } from "@/components/app-shell";

const displayFont = Instrument_Serif({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-instrument",
  display: "swap",
});

const bodyFont = Albert_Sans({
  subsets: ["latin"],
  variable: "--font-albert",
  display: "swap",
});

const sansFont = Manrope({
  subsets: ["latin"],
  variable: "--font-manrope",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "ROADWATCH — Road Intelligence & Public Accountability",
    template: "%s | ROADWATCH",
  },
  description:
    "Anonymous citizen road-damage reporting, AI visual triage, public hazard mapping, official SP4N-LAPOR! escalation, and 30/60/90-day repair verification.",
};

export const viewport: Viewport = {
  themeColor: "#060a08",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      suppressHydrationWarning
      className={`${displayFont.variable} ${bodyFont.variable} ${sansFont.variable} h-full antialiased`}
    >
      <body
        suppressHydrationWarning
        className="min-h-dvh flex flex-col text-[#f2f7f2]"
      >
        <a href="#main-content" className="skip-link">
          Skip to main content
        </a>
        <Suspense
          fallback={
            <div className="flex min-h-dvh items-center justify-center bg-[#060a08]">
              <span className="eyebrow">Roadwatch</span>
            </div>
          }
        >
          <AppShell>{children}</AppShell>
        </Suspense>
      </body>
    </html>
  );
}
