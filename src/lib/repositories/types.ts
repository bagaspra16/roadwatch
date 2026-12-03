import type {
  ActorType,
  AiAssessmentRecord,
  AiProcessingStatus,
  AnonymousReportAccessRecord,
  AuditLogRecord,
  CheckpointStatus,
  CommunityConfirmationRecord,
  ConfirmationType,
  DamageCategory,
  DuplicateSuggestionRecord,
  EvidenceStage,
  HumanReviewDecision,
  IncidentDetailBundle,
  IncidentMediaRecord,
  IncidentRecord,
  IncidentStatus,
  IncidentVisibility,
  OfficialSubmissionRecord,
  OfficialSubmissionStatus,
  PublicIncidentSummary,
  PublicPlatformStats,
  RepairMonitoringRecord,
  RepairVerificationRecord,
  SeverityLevel,
  StatusHistoryRecord,
  VerificationOutcome,
} from "@/lib/domain/types";

export interface PublicIncidentQuery {
  page?: number;
  limit?: number;
  severity?: SeverityLevel;
  damageType?: DamageCategory;
  status?: IncidentStatus;
  search?: string;
  bbox?: { minLng: number; minLat: number; maxLng: number; maxLat: number };
  includeAllVisibilities?: boolean;
}

export interface NearbyCandidate {
  id: string;
  incidentNumber: string;
  latitude: number;
  longitude: number;
  damageType: DamageCategory;
  severity: SeverityLevel;
  status: IncidentStatus;
  description: string | null;
  locationDescription: string | null;
  createdAt: string;
  distanceMeters: number;
}

export interface RoadwatchRepository {
  // Media storage
  uploadEvidenceBytes(params: {
    storagePath: string;
    buffer: Buffer;
    mimeType: string;
  }): Promise<void>;
  readEvidenceBytes(storagePath: string): Promise<{ buffer: Buffer; mimeType: string } | null>;

  // Incidents
  createIncident(input: {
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
    description: string | null;
    aiProcessingStatus: AiProcessingStatus;
  }): Promise<IncidentRecord>;

  updateIncident(
    incidentId: string,
    patch: Partial<{
      damageType: DamageCategory;
      severity: SeverityLevel;
      status: IncidentStatus;
      visibility: IncidentVisibility;
      locationDescription: string | null;
      roadName: string | null;
      municipality: string | null;
      description: string | null;
      aiProcessingStatus: AiProcessingStatus;
      mergedIntoIncidentId: string | null;
      autoDeleteAt: string | null;
      rejectionReason: string | null;
    }>
  ): Promise<IncidentRecord>;

  deleteIncidentPermanently(incidentId: string): Promise<void>;
  purgeExpiredRejectedIncidents(): Promise<number>;

  getIncidentById(id: string): Promise<IncidentRecord | null>;
  getIncidentByNumber(incidentNumber: string): Promise<IncidentRecord | null>;

  listPublicIncidents(query: PublicIncidentQuery): Promise<{
    items: PublicIncidentSummary[];
    total: number;
    page: number;
    limit: number;
  }>;

  getIncidentDetailBundle(
    incidentId: string,
    options?: { includePrivateFields?: boolean }
  ): Promise<IncidentDetailBundle | null>;

  getPublicPlatformStats(): Promise<PublicPlatformStats>;

  findNearbyIncidents(params: {
    latitude: number;
    longitude: number;
    radiusMeters: number;
    excludeIncidentId?: string;
    limit?: number;
  }): Promise<NearbyCandidate[]>;

  // Media metadata
  createIncidentMedia(input: {
    incidentId: string;
    storagePath: string;
    mimeType: string;
    fileSizeBytes: number;
    sha256Hash: string;
    evidenceStage: EvidenceStage;
    uploadedByType: ActorType;
    caption: string | null;
  }): Promise<IncidentMediaRecord>;
  getMediaById(mediaId: string): Promise<IncidentMediaRecord | null>;

  // Anonymous report access
  createAnonymousAccess(input: {
    incidentId: string;
    tokenHash: string;
    tokenHint: string;
    expiresAt: string;
  }): Promise<AnonymousReportAccessRecord>;
  getAnonymousAccessByIncidentId(
    incidentId: string
  ): Promise<AnonymousReportAccessRecord | null>;
  touchAnonymousAccess(incidentId: string): Promise<void>;

  // AI Assessments
  createAiAssessment(input: Omit<AiAssessmentRecord, "id">): Promise<AiAssessmentRecord>;
  overrideAiAssessment(params: {
    assessmentId: string;
    reviewerId: string;
    reason: string;
  }): Promise<AiAssessmentRecord>;

  // Community confirmations
  createCommunityConfirmation(input: {
    incidentId: string;
    confirmationType: ConfirmationType;
    note: string | null;
    mediaId: string | null;
    fingerprintHash: string;
  }): Promise<CommunityConfirmationRecord>;
  hasRecentCommunityConfirmation(params: {
    incidentId: string;
    fingerprintHash: string;
    confirmationType: ConfirmationType;
    withinMinutes: number;
  }): Promise<boolean>;

  // Official submissions
  createOfficialSubmission(input: {
    incidentId: string;
    channel: "SP4N_LAPOR" | "PUPR_DAERAH" | "OTHER";
    submissionStatus: OfficialSubmissionStatus;
    recommendedAuthority: string;
    authorityUncertaintyNote: string;
    complaintPackage: Record<string, unknown>;
  }): Promise<OfficialSubmissionRecord>;
  updateOfficialSubmission(
    submissionId: string,
    patch: Partial<{
      submissionStatus: OfficialSubmissionStatus;
      externalTicketNumber: string | null;
      submittedAt: string | null;
      submissionEvidenceMediaId: string | null;
      authorityResponseNote: string | null;
      authorityRespondedAt: string | null;
    }>
  ): Promise<OfficialSubmissionRecord>;
  getOfficialSubmissionById(id: string): Promise<OfficialSubmissionRecord | null>;

  // Repair verification & 30/60/90 monitoring
  createRepairVerification(input: {
    incidentId: string;
    beforeMediaId: string;
    afterMediaId: string;
    aiAssessmentId: string | null;
    aiRecommendedOutcome: VerificationOutcome;
    aiConfidence: number | null;
  }): Promise<RepairVerificationRecord>;
  reviewRepairVerification(params: {
    verificationId: string;
    humanDecision: HumanReviewDecision;
    finalOutcome: VerificationOutcome;
    overrideReason: string | null;
    reviewerId: string;
  }): Promise<RepairVerificationRecord>;
  getRepairVerificationById(id: string): Promise<RepairVerificationRecord | null>;

  createRepairMonitoringCheckpoints(
    items: Array<{
      incidentId: string;
      verificationId: string | null;
      monitoringStartedAt: string;
      checkpointDay: 30 | 60 | 90;
      dueAt: string;
      checkpointStatus: CheckpointStatus;
    }>
  ): Promise<RepairMonitoringRecord[]>;
  updateRepairMonitoringCheckpoint(
    checkpointId: string,
    patch: Partial<{
      checkpointStatus: CheckpointStatus;
      inspectionMediaId: string | null;
      aiAssessmentId: string | null;
      notes: string | null;
      inspectedAt: string | null;
    }>
  ): Promise<RepairMonitoringRecord>;
  getRepairMonitoringById(id: string): Promise<RepairMonitoringRecord | null>;

  // Duplicate suggestions
  createDuplicateSuggestion(input: {
    sourceIncidentId: string;
    candidateIncidentId: string;
    distanceMeters: number;
    similarityScore: number;
  }): Promise<DuplicateSuggestionRecord>;
  resolveDuplicateSuggestion(params: {
    suggestionId: string;
    resolutionStatus: "CONFIRMED_DUPLICATE" | "DISMISSED";
    resolvedBy: string;
  }): Promise<DuplicateSuggestionRecord>;
  getDuplicateSuggestionById(id: string): Promise<DuplicateSuggestionRecord | null>;

  // Status history & audit logs
  appendStatusHistory(input: {
    incidentId: string;
    fromStatus: IncidentStatus | null;
    toStatus: IncidentStatus;
    changedByType: ActorType;
    changedById: string | null;
    reason: string;
    metadata?: Record<string, unknown>;
  }): Promise<StatusHistoryRecord>;

  appendAuditLog(input: {
    actorType: ActorType;
    actorId: string | null;
    action: string;
    targetType: string;
    targetId: string;
    metadata?: Record<string, unknown>;
    ipHash?: string | null;
  }): Promise<AuditLogRecord>;
  listAuditLogs(limit?: number): Promise<AuditLogRecord[]>;
}
