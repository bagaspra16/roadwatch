import type {
  DamageCategory,
  IncidentStatus,
  SeverityLevel,
  VerificationOutcome,
} from "./types";

/**
 * Controlled status transition map.
 * Enforces ROADWATCH lifecycle rules:
 * - No arbitrary status jumps from clients.
 * - REPAIR_CLAIMED cannot silently jump straight to VERIFIED_RESOLVED without going
 *   through verification or explicit admin audit review.
 */
export const ALLOWED_STATUS_TRANSITIONS: Record<IncidentStatus, IncidentStatus[]> = {
  SUBMITTED: ["PROCESSING", "PENDING_AI_REVIEW", "PUBLISHED", "DUPLICATE", "REJECTED"],
  PROCESSING: ["PUBLISHED", "PENDING_AI_REVIEW", "NEEDS_MORE_EVIDENCE", "DUPLICATE", "REJECTED"],
  PENDING_AI_REVIEW: [
    "PUBLISHED",
    "READY_FOR_SUBMISSION",
    "NEEDS_MORE_EVIDENCE",
    "DUPLICATE",
    "REJECTED",
  ],
  PUBLISHED: [
    "READY_FOR_SUBMISSION",
    "SUBMITTED_TO_AUTHORITY",
    "IN_PROGRESS",
    "REPAIR_CLAIMED",
    "VERIFICATION_PENDING",
    "NEEDS_MORE_EVIDENCE",
    "DUPLICATE",
    "REJECTED",
  ],
  READY_FOR_SUBMISSION: [
    "SUBMITTED_TO_AUTHORITY",
    "UNDER_REVIEW",
    "REPAIR_CLAIMED",
    "VERIFICATION_PENDING",
    "NEEDS_MORE_EVIDENCE",
    "DUPLICATE",
    "REJECTED",
  ],
  SUBMITTED_TO_AUTHORITY: [
    "UNDER_REVIEW",
    "IN_PROGRESS",
    "REPAIR_CLAIMED",
    "VERIFICATION_PENDING",
    "NEEDS_MORE_EVIDENCE",
    "REJECTED",
  ],
  UNDER_REVIEW: [
    "IN_PROGRESS",
    "REPAIR_CLAIMED",
    "VERIFICATION_PENDING",
    "NEEDS_MORE_EVIDENCE",
    "REJECTED",
  ],
  IN_PROGRESS: [
    "REPAIR_CLAIMED",
    "VERIFICATION_PENDING",
    "NEEDS_MORE_EVIDENCE",
    "REJECTED",
  ],
  REPAIR_CLAIMED: [
    "VERIFICATION_PENDING",
    "MONITORING_30_60_90",
    "PARTIALLY_REPAIRED",
    "PUBLISHED",
    "RECURRENCE",
  ],
  VERIFICATION_PENDING: [
    "MONITORING_30_60_90",
    "VERIFIED_RESOLVED",
    "PARTIALLY_REPAIRED",
    "PUBLISHED",
    "RECURRENCE",
    "NEEDS_MORE_EVIDENCE",
  ],
  MONITORING_30_60_90: [
    "VERIFIED_RESOLVED",
    "PARTIALLY_REPAIRED",
    "RECURRENCE",
    "PUBLISHED",
  ],
  VERIFIED_RESOLVED: ["RECURRENCE", "MONITORING_30_60_90"],
  NEEDS_MORE_EVIDENCE: [
    "PUBLISHED",
    "PENDING_AI_REVIEW",
    "READY_FOR_SUBMISSION",
    "VERIFICATION_PENDING",
    "REJECTED",
    "DUPLICATE",
  ],
  PARTIALLY_REPAIRED: [
    "READY_FOR_SUBMISSION",
    "SUBMITTED_TO_AUTHORITY",
    "IN_PROGRESS",
    "REPAIR_CLAIMED",
    "VERIFICATION_PENDING",
    "MONITORING_30_60_90",
    "RECURRENCE",
  ],
  RECURRENCE: [
    "READY_FOR_SUBMISSION",
    "SUBMITTED_TO_AUTHORITY",
    "IN_PROGRESS",
    "REPAIR_CLAIMED",
    "VERIFICATION_PENDING",
  ],
  DUPLICATE: ["PUBLISHED"],
  REJECTED: ["PUBLISHED", "PENDING_AI_REVIEW"],
};

export function canTransitionStatus(
  from: IncidentStatus,
  to: IncidentStatus
): boolean {
  if (from === to) return true;
  return ALLOWED_STATUS_TRANSITIONS[from]?.includes(to) ?? false;
}

export function assertValidStatusTransition(
  from: IncidentStatus,
  to: IncidentStatus
): void {
  if (!canTransitionStatus(from, to)) {
    throw new Error(
      `Invalid incident status transition from ${from} to ${to}.`
    );
  }
}

export const STATUS_LABELS: Record<IncidentStatus, string> = {
  SUBMITTED: "Submitted",
  PROCESSING: "Processing",
  PENDING_AI_REVIEW: "Pending AI / Manual Review",
  PUBLISHED: "Published Hazard",
  READY_FOR_SUBMISSION: "Complaint Prepared",
  SUBMITTED_TO_AUTHORITY: "Submitted to Authority",
  UNDER_REVIEW: "Authority Reviewing",
  IN_PROGRESS: "Repair In Progress",
  REPAIR_CLAIMED: "Repair Claimed",
  VERIFICATION_PENDING: "Verification Pending",
  MONITORING_30_60_90: "30/60/90d Monitoring",
  VERIFIED_RESOLVED: "Verified Resolved",
  NEEDS_MORE_EVIDENCE: "Needs More Evidence",
  PARTIALLY_REPAIRED: "Partially Repaired",
  RECURRENCE: "Damage Recurrence",
  DUPLICATE: "Merged Duplicate",
  REJECTED: "Rejected",
};

export const DAMAGE_CATEGORY_LABELS: Record<DamageCategory, string> = {
  POTHOLE: "Pothole",
  ALLIGATOR_CRACKING: "Alligator Cracking",
  LONGITUDINAL_CRACK: "Longitudinal Crack",
  TRANSVERSE_CRACK: "Transverse Crack",
  RUTTING: "Rutting / Wheel Track Depression",
  SURFACE_DETERIORATION: "Surface Deterioration",
  FLOODING: "Road Flooding / Drainage Failure",
  ROAD_COLLAPSE: "Road Collapse / Sinkhole",
  OTHER: "Other Road Damage",
  UNVERIFIABLE: "Unverifiable Evidence",
};

export const SEVERITY_LABELS: Record<SeverityLevel, string> = {
  LOW: "Low",
  MEDIUM: "Medium",
  HIGH: "High",
  CRITICAL: "Critical",
};

export const VERIFICATION_OUTCOME_LABELS: Record<VerificationOutcome, string> = {
  REPAIRED: "Repaired",
  PARTIALLY_REPAIRED: "Partially Repaired",
  STILL_DAMAGED: "Still Damaged",
  RECURRENCE: "Damage Recurrence",
  UNVERIFIABLE: "Unverifiable",
};

export function getNextRecommendedAction(status: IncidentStatus): string {
  switch (status) {
    case "SUBMITTED":
    case "PROCESSING":
      return "Awaiting initial photographic triage and publication.";
    case "PENDING_AI_REVIEW":
      return "Automated vision assessment is pending or queued for human review. Community members can still inspect and add evidence.";
    case "PUBLISHED":
      return "Generate an official SP4N-LAPOR! complaint package and submit it to the responsible road authority.";
    case "READY_FOR_SUBMISSION":
      return "Complaint package is prepared. Submit via SP4N-LAPOR! and return with your ticket reference number.";
    case "SUBMITTED_TO_AUTHORITY":
      return "Official report recorded. Monitor authority response and submit follow-up photos if road conditions worsen.";
    case "UNDER_REVIEW":
    case "IN_PROGRESS":
      return "Track field progress and capture before-and-after evidence once work is completed.";
    case "REPAIR_CLAIMED":
    case "VERIFICATION_PENDING":
      return "Upload a current road photograph at the exact location to verify whether the repair resolved the damage.";
    case "MONITORING_30_60_90":
      return "Complete scheduled 30, 60, and 90-day condition checkpoints with photographic proof.";
    case "PARTIALLY_REPAIRED":
      return "Residual damage remains. Escalate follow-up evidence or re-open official complaint tracking.";
    case "RECURRENCE":
      return "Damage reappeared after repair. Escalate recurrence evidence to the road authority.";
    case "NEEDS_MORE_EVIDENCE":
      return "Upload a clearer, well-lit photograph showing the road hazard and surrounding context.";
    case "VERIFIED_RESOLVED":
      return "Repair verified. Continue reporting if surface deterioration reappears.";
    case "DUPLICATE":
      return "This report was linked to an existing nearby incident record.";
    case "REJECTED":
      return "Report did not meet public hazard evidence criteria.";
  }
}
