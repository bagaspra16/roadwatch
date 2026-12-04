import {
  DAMAGE_CATEGORY_LABELS,
  SEVERITY_LABELS,
  STATUS_LABELS,
  VERIFICATION_OUTCOME_LABELS,
} from "@/lib/domain/lifecycle";
import type {
  DamageCategory,
  IncidentStatus,
  SeverityLevel,
  VerificationOutcome,
} from "@/lib/domain/types";
import { cn } from "@/lib/utils";

const SEVERITY_STYLES: Record<SeverityLevel, string> = {
  LOW: "bg-sky-400/15 text-sky-200 border-sky-300/30",
  MEDIUM: "bg-amber-300/15 text-amber-200 border-amber-300/30",
  HIGH: "bg-orange-400/15 text-orange-200 border-orange-300/30",
  CRITICAL: "bg-red-500/20 text-red-200 border-red-400/35",
};

export function SeverityBadge({
  severity,
  className,
}: {
  severity: SeverityLevel;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide backdrop-blur-md",
        SEVERITY_STYLES[severity],
        className
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "h-1.5 w-1.5 rounded-full",
          severity === "CRITICAL"
            ? "bg-red-400"
            : severity === "HIGH"
              ? "bg-orange-400"
              : severity === "MEDIUM"
                ? "bg-amber-300"
                : "bg-sky-300"
        )}
      />
      {SEVERITY_LABELS[severity]}
    </span>
  );
}

export function StatusBadge({
  status,
  className,
}: {
  status: IncidentStatus;
  className?: string;
}) {
  const tone =
    status === "VERIFIED_RESOLVED"
      ? "bg-emerald-400/15 text-emerald-200 border-emerald-300/30"
      : status === "MONITORING_30_60_90"
        ? "bg-teal-400/15 text-teal-200 border-teal-300/30"
        : status === "RECURRENCE" || status === "REJECTED"
          ? "bg-red-500/20 text-red-200 border-red-400/35"
          : status === "SUBMITTED_TO_AUTHORITY" ||
              status === "UNDER_REVIEW" ||
              status === "IN_PROGRESS"
            ? "bg-indigo-400/15 text-indigo-200 border-indigo-300/30"
            : status === "PENDING_AI_REVIEW" || status === "VERIFICATION_PENDING"
              ? "bg-amber-300/15 text-amber-200 border-amber-300/30"
              : "bg-white/10 text-slate-200 border-white/20";

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium backdrop-blur-md",
        tone,
        className
      )}
    >
      {STATUS_LABELS[status]}
    </span>
  );
}

export function CategoryBadge({
  category,
  className,
}: {
  category: DamageCategory;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border border-white/15 bg-white/[0.06] px-2.5 py-0.5 text-xs font-medium text-slate-200 backdrop-blur-md",
        className
      )}
    >
      {DAMAGE_CATEGORY_LABELS[category]}
    </span>
  );
}

export function VerificationOutcomeBadge({
  outcome,
}: {
  outcome: VerificationOutcome;
}) {
  const tone =
    outcome === "REPAIRED"
      ? "bg-emerald-400/15 text-emerald-200 border-emerald-300/30"
      : outcome === "PARTIALLY_REPAIRED"
        ? "bg-amber-300/15 text-amber-200 border-amber-300/30"
        : outcome === "STILL_DAMAGED" || outcome === "RECURRENCE"
          ? "bg-red-500/20 text-red-200 border-red-400/35"
          : "bg-white/10 text-slate-200 border-white/20";
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold backdrop-blur-md",
        tone
      )}
    >
      {VERIFICATION_OUTCOME_LABELS[outcome]}
    </span>
  );
}
