import type { Metadata } from "next";
import { ReportForm } from "@/components/report-form";

export const metadata: Metadata = {
  title: "Report Road Damage",
  description:
    "Submit an anonymous road hazard report with photograph and location—no registration or login required.",
};

export default function ReportPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 py-8">
      <div className="mb-6">
        <p className="font-mono text-xs uppercase tracking-widest text-[#e11d2e]">
          NO ACCOUNT REQUIRED · ANONYMOUS SUBMISSION
        </p>
        <h1 className="mt-1 text-3xl sm:text-4xl font-semibold tracking-tight text-[#111214]">
          Report Road Damage
        </h1>
        <p className="mt-2 text-sm sm:text-base text-zinc-600">
          Capture a photograph, confirm the location, and receive a persistent
          Incident ID and private recovery access code immediately.
        </p>
      </div>

      <ReportForm />
    </div>
  );
}
