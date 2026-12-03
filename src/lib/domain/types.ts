export const DAMAGE_CATEGORIES = [
  "POTHOLE",
  "ALLIGATOR_CRACKING",
  "LONGITUDINAL_CRACK",
  "TRANSVERSE_CRACK",
  "RUTTING",
  "SURFACE_DETERIORATION",
  "FLOODING",
  "ROAD_COLLAPSE",
  "OTHER",
  "UNVERIFIABLE",
] as const;

export type DamageCategory = (typeof DAMAGE_CATEGORIES)[number];

export const SEVERITY_LEVELS = ["LOW", "MEDIUM", "HIGH", "CRITICAL"] as const;
export type SeverityLevel = (typeof SEVERITY_LEVELS)[number];

export const INCIDENT_STATUSES = [
  "SUBMITTED",
  "PROCESSING",
  "PENDING_AI_REVIEW",
  "PUBLISHED",
  "READY_FOR_SUBMISSION",
  "SUBMITTED_TO_AUTHORITY",
  "UNDER_REVIEW",
  "IN_PROGRESS",
  "REPAIR_CLAIMED",
  "VERIFICATION_PENDING",
  "MONITORING_30_60_90",
  "VERIFIED_RESOLVED",
  "NEEDS_MORE_EVIDENCE",
  "PARTIALLY_REPAIRED",
  "RECURRENCE",
  "DUPLICATE",
  "REJECTED",
] as const;

export type IncidentStatus = (typeof INCIDENT_STATUSES)[number];

export const INCIDENT_VISIBILITIES = ["PUBLIC", "HIDDEN", "FLAGGED"] as const;
export type IncidentVisibility = (typeof INCIDENT_VISIBILITIES)[number];

export const EVIDENCE_STAGES = [
  "INITIAL",
  "ADDITIONAL",
  "SUBMISSION_PROOF",
  "REPAIR_CLAIM",
  "CHECKPOINT_30",
  "CHECKPOINT_60",
  "CHECKPOINT_90",
] as const;
export type EvidenceStage = (typeof EVIDENCE_STAGES)[number];

export const ACTOR_TYPES = [
  "SYSTEM",
  "ANONYMOUS_REPORTER",
  "COMMUNITY",
  "ADMIN",
] as const;
export type ActorType = (typeof ACTOR_TYPES)[number];

export const CONFIRMATION_TYPES = [
  "STILL_DAMAGED",
  "APPEARS_REPAIRED",
  "WORSENING",
  "FLAG_INACCURATE",
  "FLAG_DUPLICATE",
] as const;
export type ConfirmationType = (typeof CONFIRMATION_TYPES)[number];

export const OFFICIAL_SUBMISSION_STATUSES = [
  "PREPARED",
  "SUBMITTED_BY_USER",
  "EVIDENCE_RECEIVED",
  "AUTHORITY_RESPONDED",
] as const;
export type OfficialSubmissionStatus =
  (typeof OFFICIAL_SUBMISSION_STATUSES)[number];

export const VERIFICATION_OUTCOMES = [
  "REPAIRED",
  "PARTIALLY_REPAIRED",
  "STILL_DAMAGED",
  "RECURRENCE",
  "UNVERIFIABLE",
] as const;
export type VerificationOutcome = (typeof VERIFICATION_OUTCOMES)[number];

export const HUMAN_REVIEW_DECISIONS = [
  "PENDING",
  "ACCEPTED",
  "OVERRIDDEN",
  "MORE_PHOTOS_REQUESTED",
  "REJECTED",
] as const;
export type HumanReviewDecision = (typeof HUMAN_REVIEW_DECISIONS)[number];

export const CHECKPOINT_STATUSES = [
  "SCHEDULED",
  "DUE",
  "INSPECTED_GOOD",
  "RECURRENCE_DETECTED",
  "INSUFFICIENT_EVIDENCE",
  "MISSED",
] as const;
export type CheckpointStatus = (typeof CHECKPOINT_STATUSES)[number];

export type AiProcessingStatus =
  | "PENDING"
  | "COMPLETED"
  | "FAILED"
  | "SKIPPED_NO_CONFIG";

export interface IncidentRecord {
  id: string;
  incidentNumber: string;
  latitude: number;
  longitude: number;
  locationDescription: string | null;
  roadName: string | null;
  municipality: string | null;
  damageType: DamageCategory;
  reporterDamageType: DamageCategory | null;
  severity: SeverityLevel;
  status: IncidentStatus;
  visibility: IncidentVisibility;
  description: string | null;
  aiProcessingStatus: AiProcessingStatus;
  mergedIntoIncidentId: string | null;
  autoDeleteAt?: string | null;
  rejectionReason?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface IncidentMediaRecord {
  id: string;
  incidentId: string;
  storagePath: string;
  mediaType: "IMAGE";
  mimeType: string;
  fileSizeBytes: number;
  sha256Hash: string;
  evidenceStage: EvidenceStage;
  uploadedByType: ActorType;
  caption: string | null;
  uploadedAt: string;
}

export interface AnonymousReportAccessRecord {
  id: string;
  incidentId: string;
  tokenHash: string;
  tokenHint: string;
  createdAt: string;
  expiresAt: string;
  revokedAt: string | null;
  lastAccessedAt: string | null;
}

export interface AiAssessmentRecord {
  id: string;
  incidentId: string;
  assessmentKind: "INITIAL_DAMAGE" | "REPAIR_COMPARISON";
  mediaId: string | null;
  baselineMediaId: string | null;
  provider: string;
  modelIdentifier: string;
  processingStatus: "COMPLETED" | "FAILED" | "PENDING";
  damageDetected: boolean | null;
  damageType: DamageCategory | null;
  severity: SeverityLevel | null;
  roadSurface: string | null;
  safetyRisk: string | null;
  evidenceQuality: string | null;
  confidence: number | null;
  observations: string[];
  limitations: string[];
  needsHumanReview: boolean;
  recommendedAction: string | null;
  verificationOutcome: VerificationOutcome | null;
  rawResponse?: unknown;
  errorCode: string | null;
  errorMessage: string | null;
  assessedAt: string;
  overriddenBy: string | null;
  overrideReason: string | null;
  overriddenAt: string | null;
}

export interface CommunityConfirmationRecord {
  id: string;
  incidentId: string;
  confirmationType: ConfirmationType;
  note: string | null;
  mediaId: string | null;
  fingerprintHash: string;
  createdAt: string;
}

export interface OfficialSubmissionRecord {
  id: string;
  incidentId: string;
  channel: "SP4N_LAPOR" | "PUPR_DAERAH" | "OTHER";
  submissionStatus: OfficialSubmissionStatus;
  recommendedAuthority: string;
  authorityUncertaintyNote: string;
  complaintPackage: Record<string, unknown>;
  externalTicketNumber: string | null;
  submittedAt: string | null;
  submissionEvidenceMediaId: string | null;
  authorityResponseNote: string | null;
  authorityRespondedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RepairVerificationRecord {
  id: string;
  incidentId: string;
  beforeMediaId: string;
  afterMediaId: string;
  aiAssessmentId: string | null;
  aiRecommendedOutcome: VerificationOutcome;
  aiConfidence: number | null;
  humanDecision: HumanReviewDecision;
  finalOutcome: VerificationOutcome | null;
  overrideReason: string | null;
  reviewerId: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

export interface RepairMonitoringRecord {
  id: string;
  incidentId: string;
  verificationId: string | null;
  monitoringStartedAt: string;
  checkpointDay: 30 | 60 | 90;
  dueAt: string;
  checkpointStatus: CheckpointStatus;
  inspectionMediaId: string | null;
  aiAssessmentId: string | null;
  notes: string | null;
  inspectedAt: string | null;
  createdAt: string;
}

export interface StatusHistoryRecord {
  id: string;
  incidentId: string;
  fromStatus: IncidentStatus | null;
  toStatus: IncidentStatus;
  changedByType: ActorType;
  changedById: string | null;
  reason: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface DuplicateSuggestionRecord {
  id: string;
  sourceIncidentId: string;
  candidateIncidentId: string;
  distanceMeters: number;
  similarityScore: number;
  resolutionStatus: "PENDING" | "CONFIRMED_DUPLICATE" | "DISMISSED";
  resolvedBy: string | null;
  resolvedAt: string | null;
  createdAt: string;
}

export interface AuditLogRecord {
  id: string;
  actorType: ActorType;
  actorId: string | null;
  action: string;
  targetType: string;
  targetId: string;
  metadata: Record<string, unknown>;
  ipHash: string | null;
  createdAt: string;
}

export interface PublicIncidentSummary extends IncidentRecord {
  coverMediaId: string | null;
  confirmationCounts: Record<ConfirmationType, number>;
  hasOfficialSubmission: boolean;
  latestVerificationOutcome: VerificationOutcome | null;
}

export interface IncidentDetailBundle {
  incident: IncidentRecord;
  media: IncidentMediaRecord[];
  aiAssessments: AiAssessmentRecord[];
  confirmations: Omit<CommunityConfirmationRecord, "fingerprintHash">[];
  confirmationCounts: Record<ConfirmationType, number>;
  officialSubmissions: OfficialSubmissionRecord[];
  repairVerifications: RepairVerificationRecord[];
  repairMonitoring: RepairMonitoringRecord[];
  statusHistory: StatusHistoryRecord[];
  duplicateSuggestions: Array<
    DuplicateSuggestionRecord & { candidateIncidentNumber?: string }
  >;
}

export interface PublicPlatformStats {
  totalPublished: number;
  activeHazards: number;
  escalatedToAuthority: number;
  repairsVerified: number;
  monitoringCheckpointsActive: number;
  criticalCount: number;
  highCount: number;
}
