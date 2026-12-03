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
  LOW: "bg-blue-50 text-blue-800 border-blue-200",
  MEDIUM: "bg-amber-50 text-amber-800 border-amber-200",
  HIGH: "bg-orange-50 text-orange-800 border-orange-200",
  CRITICAL: "bg-red-50 text-red-800 border-red-300",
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
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide",
        SEVERITY_STYLES[severity],
        className
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "h-1.5 w-1.5 rounded-full",
          severity === "CRITICAL"
            ? "bg-red-600"
            : severity === "HIGH"
              ? "bg-orange-600"
              : severity === "MEDIUM"
                ? "bg-amber-600"
                : "bg-blue-600"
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
      ? "bg-emerald-50 text-emerald-800 border-emerald-200"
      : status === "MONITORING_30_60_90"
        ? "bg-teal-50 text-teal-800 border-teal-200"
        : status === "RECURRENCE" || status === "REJECTED"
          ? "bg-red-50 text-red-800 border-red-200"
          : status === "SUBMITTED_TO_AUTHORITY" ||
              status === "UNDER_REVIEW" ||
              status === "IN_PROGRESS"
            ? "bg-indigo-50 text-indigo-800 border-indigo-200"
            : status === "PENDING_AI_REVIEW" || status === "VERIFICATION_PENDING"
              ? "bg-amber-50 text-amber-800 border-amber-200"
              : "bg-zinc-100 text-zinc-800 border-zinc-200";

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium",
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
        "inline-flex items-center rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-0.5 text-xs font-medium text-zinc-700",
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
      ? "bg-emerald-50 text-emerald-800 border-emerald-200"
      : outcome === "PARTIALLY_REPAIRED"
        ? "bg-amber-50 text-amber-800 border-amber-200"
        : outcome === "STILL_DAMAGED" || outcome === "RECURRENCE"
          ? "bg-red-50 text-red-800 border-red-200"
          : "bg-zinc-100 text-zinc-700 border-zinc-200";
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold",
        tone
      )}
    >
      {VERIFICATION_OUTCOME_LABELS[outcome]}
    </span>
  );
}
