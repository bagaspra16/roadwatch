import type { Metadata } from "next";
import { ReportForm } from "@/components/report-form";

export const metadata: Metadata = {
  title: "Report Road Damage",
  description:
    "Submit an anonymous road hazard report with photograph and location—no registration or login required.",
};

export default function ReportPage() {
  return (
    <div className="app-shell max-w-7xl">
      <div className="shrink-0 flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="eyebrow text-[#ff8a8d]">
            No account required · anonymous submission
          </p>
          <h1 className="display-font text-2xl sm:text-3xl tracking-tight text-white leading-tight">
            Report Road Damage
          </h1>
        </div>
        <p className="hidden md:block max-w-md text-right text-xs text-slate-400">
          Capture a photo, pin the location on OpenStreetMap, and receive your
          Incident ID &amp; Private Access Code immediately.
        </p>
      </div>

      <ReportForm />
    </div>
  );
}
