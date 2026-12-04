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
    default: "MataJalan — Intelijen Jalan & Akuntabilitas Publik",
    template: "%s | MataJalan",
  },
  description:
    "Pelaporan kerusakan jalan anonim oleh warga, triase visual AI, pemetaan bahaya publik, eskalasi resmi SP4N-LAPOR!, dan verifikasi perbaikan 30/60/90 hari.",
};

export const viewport: Viewport = {
  themeColor: "#060a08",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="id"
      data-scroll-behavior="smooth"
      suppressHydrationWarning
      className={`${displayFont.variable} ${bodyFont.variable} ${sansFont.variable} h-full antialiased`}
    >
      <body
        suppressHydrationWarning
        className="min-h-dvh flex flex-col text-[#f2f7f2]"
      >
        <a href="#main-content" className="skip-link">
          Lewati ke konten utama
        </a>
        <Suspense
          fallback={
            <div className="flex min-h-dvh items-center justify-center bg-[#060a08]">
              <span className="eyebrow">MataJalan</span>
            </div>
          }
        >
          <AppShell>{children}</AppShell>
        </Suspense>
      </body>
    </html>
  );
}
