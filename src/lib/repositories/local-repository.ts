import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import type {
  AiAssessmentRecord,
  AnonymousReportAccessRecord,
  AuditLogRecord,
  CommunityConfirmationRecord,
  ConfirmationType,
  DuplicateSuggestionRecord,
  IncidentDetailBundle,
  IncidentMediaRecord,
  IncidentRecord,
  OfficialSubmissionRecord,
  OfficialSubmissionStatus,
  PublicIncidentSummary,
  PublicPlatformStats,
  RepairMonitoringRecord,
  RepairVerificationRecord,
  StatusHistoryRecord,
} from "@/lib/domain/types";
import { haversineDistanceMeters } from "@/lib/geo/spatial";
import type {
  NearbyCandidate,
  PublicIncidentQuery,
  RoadwatchRepository,
} from "./types";

interface LocalDatabaseState {
  incidents: IncidentRecord[];
  incidentMedia: IncidentMediaRecord[];
  anonymousAccess: AnonymousReportAccessRecord[];
  aiAssessments: AiAssessmentRecord[];
  communityConfirmations: CommunityConfirmationRecord[];
  officialSubmissions: OfficialSubmissionRecord[];
  repairVerifications: RepairVerificationRecord[];
  repairMonitoring: RepairMonitoringRecord[];
  statusHistory: StatusHistoryRecord[];
  duplicateSuggestions: DuplicateSuggestionRecord[];
  auditLogs: AuditLogRecord[];
}

const DEFAULT_STATE: LocalDatabaseState = {
  incidents: [],
  incidentMedia: [],
  anonymousAccess: [],
  aiAssessments: [],
  communityConfirmations: [],
  officialSubmissions: [],
  repairVerifications: [],
  repairMonitoring: [],
  statusHistory: [],
  duplicateSuggestions: [],
  auditLogs: [],
};

function getDataDir(): string {
  // On Vercel serverless, process.cwd() (/var/task) is read-only.
  if (process.env.VERCEL === "1") {
    return path.join("/tmp", ".roadwatch-data");
  }
  return path.join(process.cwd(), ".roadwatch-data");
}

function getDbFilePath(): string {
  return path.join(getDataDir(), "db.json");
}

function getEvidenceDir(): string {
  return path.join(getDataDir(), "evidence");
}

let writeMutex: Promise<void> = Promise.resolve();

function withWriteLock<T>(fn: () => Promise<T>): Promise<T> {
  const next = writeMutex.then(fn, fn);
  writeMutex = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

async function readState(): Promise<LocalDatabaseState> {
  try {
    const raw = await fs.readFile(getDbFilePath(), "utf8");
    const parsed = JSON.parse(raw) as Partial<LocalDatabaseState>;
    return {
      incidents: parsed.incidents ?? [],
      incidentMedia: parsed.incidentMedia ?? [],
      anonymousAccess: parsed.anonymousAccess ?? [],
      aiAssessments: parsed.aiAssessments ?? [],
      communityConfirmations: parsed.communityConfirmations ?? [],
      officialSubmissions: parsed.officialSubmissions ?? [],
      repairVerifications: parsed.repairVerifications ?? [],
      repairMonitoring: parsed.repairMonitoring ?? [],
      statusHistory: parsed.statusHistory ?? [],
      duplicateSuggestions: parsed.duplicateSuggestions ?? [],
      auditLogs: parsed.auditLogs ?? [],
    };
  } catch {
    return structuredClone(DEFAULT_STATE);
  }
}

async function writeState(state: LocalDatabaseState): Promise<void> {
  await fs.mkdir(getDataDir(), { recursive: true });
  const tmpPath = `${getDbFilePath()}.${crypto.randomUUID()}.tmp`;
  await fs.writeFile(tmpPath, JSON.stringify(state, null, 2), "utf8");
  await fs.rename(tmpPath, getDbFilePath());
}

function emptyConfirmationCounts(): Record<ConfirmationType, number> {
  return {
    STILL_DAMAGED: 0,
    APPEARS_REPAIRED: 0,
    WORSENING: 0,
    FLAG_INACCURATE: 0,
    FLAG_DUPLICATE: 0,
  };
}

function mimeFromExt(storagePath: string): string {
  if (storagePath.endsWith(".png")) return "image/png";
  if (storagePath.endsWith(".webp")) return "image/webp";
  return "image/jpeg";
}

export class LocalRoadwatchRepository implements RoadwatchRepository {
  async uploadEvidenceBytes(params: {
    storagePath: string;
    buffer: Buffer;
    mimeType: string;
  }): Promise<void> {
    const safeRel = params.storagePath.replace(/^\/+/, "").replace(/\.\./g, "");
    const targetPath = path.join(getEvidenceDir(), safeRel);
    await fs.mkdir(path.dirname(targetPath), { recursive: true });
    await fs.writeFile(targetPath, params.buffer);
  }

  async readEvidenceBytes(
    storagePath: string
  ): Promise<{ buffer: Buffer; mimeType: string } | null> {
    const safeRel = storagePath.replace(/^\/+/, "").replace(/\.\./g, "");
    const targetPath = path.join(getEvidenceDir(), safeRel);
    try {
      const buffer = await fs.readFile(targetPath);
      return { buffer, mimeType: mimeFromExt(safeRel) };
    } catch {
      return null;
    }
  }

  async createIncident(input: {
    incidentNumber: string;
    latitude: number;
    longitude: number;
    locationDescription: string | null;
    roadName: string | null;
    municipality: string | null;
    damageType: IncidentRecord["damageType"];
    reporterDamageType: IncidentRecord["reporterDamageType"];
    severity: IncidentRecord["severity"];
    status: IncidentRecord["status"];
    description: string | null;
    aiProcessingStatus: IncidentRecord["aiProcessingStatus"];
  }): Promise<IncidentRecord> {
    return withWriteLock(async () => {
      const state = await readState();
      const now = new Date().toISOString();
      const record: IncidentRecord = {
        id: crypto.randomUUID(),
        incidentNumber: input.incidentNumber,
        latitude: input.latitude,
        longitude: input.longitude,
        locationDescription: input.locationDescription,
        roadName: input.roadName,
        municipality: input.municipality,
        damageType: input.damageType,
        reporterDamageType: input.reporterDamageType,
        severity: input.severity,
        status: input.status,
        visibility: "PUBLIC",
        description: input.description,
        aiProcessingStatus: input.aiProcessingStatus,
        mergedIntoIncidentId: null,
        createdAt: now,
        updatedAt: now,
      };
      state.incidents.push(record);
      await writeState(state);
      return record;
    });
  }

  async updateIncident(
    incidentId: string,
    patch: Partial<{
      damageType: IncidentRecord["damageType"];
      severity: IncidentRecord["severity"];
      status: IncidentRecord["status"];
      visibility: IncidentRecord["visibility"];
      locationDescription: string | null;
      roadName: string | null;
      municipality: string | null;
      description: string | null;
      aiProcessingStatus: IncidentRecord["aiProcessingStatus"];
      mergedIntoIncidentId: string | null;
      autoDeleteAt: string | null;
      rejectionReason: string | null;
    }>
  ): Promise<IncidentRecord> {
    return withWriteLock(async () => {
      const state = await readState();
      const idx = state.incidents.findIndex((i) => i.id === incidentId);
      if (idx === -1) throw new Error("Insiden tidak ditemukan.");
      const updated: IncidentRecord = {
        ...state.incidents[idx]!,
        ...patch,
        updatedAt: new Date().toISOString(),
      };
      state.incidents[idx] = updated;
      await writeState(state);
      return updated;
    });
  }

  async deleteIncidentPermanently(incidentId: string): Promise<void> {
    const mediaToDelete: string[] = [];
    await withWriteLock(async () => {
      const state = await readState();
      for (const m of state.incidentMedia) {
        if (m.incidentId === incidentId) mediaToDelete.push(m.storagePath);
      }
      state.incidents = state.incidents.filter((i) => i.id !== incidentId);
      state.incidentMedia = state.incidentMedia.filter(
        (m) => m.incidentId !== incidentId
      );
      state.anonymousAccess = state.anonymousAccess.filter(
        (a) => a.incidentId !== incidentId
      );
      state.aiAssessments = state.aiAssessments.filter(
        (a) => a.incidentId !== incidentId
      );
      state.communityConfirmations = state.communityConfirmations.filter(
        (c) => c.incidentId !== incidentId
      );
      state.officialSubmissions = state.officialSubmissions.filter(
        (s) => s.incidentId !== incidentId
      );
      state.repairVerifications = state.repairVerifications.filter(
        (v) => v.incidentId !== incidentId
      );
      state.repairMonitoring = state.repairMonitoring.filter(
        (m) => m.incidentId !== incidentId
      );
      state.statusHistory = state.statusHistory.filter(
        (h) => h.incidentId !== incidentId
      );
      state.duplicateSuggestions = state.duplicateSuggestions.filter(
        (d) =>
          d.sourceIncidentId !== incidentId &&
          d.candidateIncidentId !== incidentId
      );
      await writeState(state);
    });

    for (const rel of mediaToDelete) {
      const safeRel = rel.replace(/^\/+/, "").replace(/\.\./g, "");
      await fs.rm(path.join(getEvidenceDir(), safeRel), { force: true });
    }
  }

  async purgeExpiredRejectedIncidents(): Promise<number> {
    const state = await readState();
    const now = Date.now();
    const expiredIds = state.incidents
      .filter(
        (i) =>
          i.status === "REJECTED" &&
          i.autoDeleteAt &&
          new Date(i.autoDeleteAt).getTime() <= now
      )
      .map((i) => i.id);

    for (const id of expiredIds) {
      await this.deleteIncidentPermanently(id);
    }
    return expiredIds.length;
  }

  async getIncidentById(id: string): Promise<IncidentRecord | null> {
    const state = await readState();
    return state.incidents.find((i) => i.id === id) ?? null;
  }

  async getIncidentByNumber(
    incidentNumber: string
  ): Promise<IncidentRecord | null> {
    const state = await readState();
    const norm = incidentNumber.trim().toUpperCase();
    return (
      state.incidents.find((i) => i.incidentNumber.toUpperCase() === norm) ??
      null
    );
  }

  async listPublicIncidents(query: PublicIncidentQuery): Promise<{
    items: PublicIncidentSummary[];
    total: number;
    page: number;
    limit: number;
  }> {
    await this.purgeExpiredRejectedIncidents();
    const state = await readState();
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(250, Math.max(1, query.limit ?? 25));

    let filtered = state.incidents.filter((inc) =>
      query.includeAllVisibilities ? true : inc.visibility === "PUBLIC"
    );

    if (query.severity) {
      filtered = filtered.filter((inc) => inc.severity === query.severity);
    }
    if (query.damageType) {
      filtered = filtered.filter((inc) => inc.damageType === query.damageType);
    }
    if (query.status) {
      filtered = filtered.filter((inc) => inc.status === query.status);
    }
    if (query.bbox) {
      const { minLng, minLat, maxLng, maxLat } = query.bbox;
      filtered = filtered.filter(
        (inc) =>
          inc.longitude >= minLng &&
          inc.longitude <= maxLng &&
          inc.latitude >= minLat &&
          inc.latitude <= maxLat
      );
    }
    if (query.search) {
      const q = query.search.trim().toLowerCase();
      filtered = filtered.filter((inc) =>
        [
          inc.incidentNumber,
          inc.locationDescription,
          inc.roadName,
          inc.municipality,
          inc.description,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(q)
      );
    }

    filtered.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const total = filtered.length;
    const paged = filtered.slice((page - 1) * limit, page * limit);

    const items: PublicIncidentSummary[] = paged.map((inc) => {
      const media = state.incidentMedia.filter((m) => m.incidentId === inc.id);
      const counts = emptyConfirmationCounts();
      for (const c of state.communityConfirmations) {
        if (c.incidentId === inc.id) {
          counts[c.confirmationType] = (counts[c.confirmationType] ?? 0) + 1;
        }
      }
      const submissions = state.officialSubmissions.filter(
        (s) => s.incidentId === inc.id
      );
      const verifications = state.repairVerifications
        .filter((v) => v.incidentId === inc.id)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

      return {
        ...inc,
        coverMediaId: media[0]?.id ?? null,
        confirmationCounts: counts,
        hasOfficialSubmission: submissions.some(
          (s) => s.submissionStatus !== "PREPARED"
        ),
        latestVerificationOutcome:
          verifications[0]?.finalOutcome ??
          verifications[0]?.aiRecommendedOutcome ??
          null,
      };
    });

    return { items, total, page, limit };
  }

  async getIncidentDetailBundle(
    incidentId: string,
    options?: { includePrivateFields?: boolean }
  ): Promise<IncidentDetailBundle | null> {
    const state = await readState();
    const incident = state.incidents.find((i) => i.id === incidentId);
    if (!incident) return null;

    const media = state.incidentMedia
      .filter((m) => m.incidentId === incidentId)
      .sort((a, b) => a.uploadedAt.localeCompare(b.uploadedAt));

    const aiAssessments = state.aiAssessments
      .filter((a) => a.incidentId === incidentId)
      .sort((a, b) => b.assessedAt.localeCompare(a.assessedAt))
      .map((a) => {
        if (options?.includePrivateFields) return a;
        const rest = { ...a };
        delete rest.rawResponse;
        return rest;
      });

    const confirmationsRaw = state.communityConfirmations
      .filter((c) => c.incidentId === incidentId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const confirmationCounts = emptyConfirmationCounts();
    const confirmations = confirmationsRaw.map((c) => {
      confirmationCounts[c.confirmationType] =
        (confirmationCounts[c.confirmationType] ?? 0) + 1;
      const { fingerprintHash: _omit, ...safe } = c;
      void _omit;
      return safe;
    });

    const officialSubmissions = state.officialSubmissions
      .filter((s) => s.incidentId === incidentId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const repairVerifications = state.repairVerifications
      .filter((v) => v.incidentId === incidentId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const repairMonitoring = state.repairMonitoring
      .filter((m) => m.incidentId === incidentId)
      .sort((a, b) => a.checkpointDay - b.checkpointDay);

    const statusHistory = state.statusHistory
      .filter((h) => h.incidentId === incidentId)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

    const duplicateSuggestions = state.duplicateSuggestions
      .filter((d) => d.sourceIncidentId === incidentId)
      .map((d) => ({
        ...d,
        candidateIncidentNumber: state.incidents.find(
          (i) => i.id === d.candidateIncidentId
        )?.incidentNumber,
      }));

    return {
      incident,
      media,
      aiAssessments,
      confirmations,
      confirmationCounts,
      officialSubmissions,
      repairVerifications,
      repairMonitoring,
      statusHistory,
      duplicateSuggestions,
    };
  }

  async getPublicPlatformStats(): Promise<PublicPlatformStats> {
    await this.purgeExpiredRejectedIncidents();
    const state = await readState();
    const pub = state.incidents.filter((i) => i.visibility === "PUBLIC");
    const activeStatuses = new Set([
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
      "NEEDS_MORE_EVIDENCE",
      "PARTIALLY_REPAIRED",
      "RECURRENCE",
    ]);

    const escalatedIds = new Set(
      state.officialSubmissions
        .filter((s) => s.submissionStatus !== "PREPARED")
        .map((s) => s.incidentId)
    );

    return {
      totalPublished: pub.length,
      activeHazards: pub.filter((i) => activeStatuses.has(i.status)).length,
      escalatedToAuthority: pub.filter(
        (i) =>
          escalatedIds.has(i.id) ||
          ["SUBMITTED_TO_AUTHORITY", "UNDER_REVIEW", "IN_PROGRESS"].includes(
            i.status
          )
      ).length,
      repairsVerified: pub.filter(
        (i) => i.status === "VERIFIED_RESOLVED" || i.status === "MONITORING_30_60_90"
      ).length,
      monitoringCheckpointsActive: state.repairMonitoring.filter(
        (m) => m.checkpointStatus === "SCHEDULED" || m.checkpointStatus === "DUE"
      ).length,
      criticalCount: pub.filter((i) => i.severity === "CRITICAL").length,
      highCount: pub.filter((i) => i.severity === "HIGH").length,
    };
  }

  async findNearbyIncidents(params: {
    latitude: number;
    longitude: number;
    radiusMeters: number;
    excludeIncidentId?: string;
    limit?: number;
  }): Promise<NearbyCandidate[]> {
    const state = await readState();
    const candidates: NearbyCandidate[] = [];

    for (const inc of state.incidents) {
      if (inc.visibility !== "PUBLIC") continue;
      if (inc.status === "REJECTED" || inc.status === "DUPLICATE") continue;
      if (params.excludeIncidentId && inc.id === params.excludeIncidentId) continue;

      const dist = haversineDistanceMeters(
        params.latitude,
        params.longitude,
        inc.latitude,
        inc.longitude
      );
      if (dist <= params.radiusMeters) {
        candidates.push({
          id: inc.id,
          incidentNumber: inc.incidentNumber,
          latitude: inc.latitude,
          longitude: inc.longitude,
          damageType: inc.damageType,
          severity: inc.severity,
          status: inc.status,
          description: inc.description,
          locationDescription: inc.locationDescription,
          createdAt: inc.createdAt,
          distanceMeters: Math.round(dist * 10) / 10,
        });
      }
    }

    candidates.sort((a, b) => a.distanceMeters - b.distanceMeters);
    return candidates.slice(0, params.limit ?? 10);
  }

  async createIncidentMedia(input: {
    incidentId: string;
    storagePath: string;
    mimeType: string;
    fileSizeBytes: number;
    sha256Hash: string;
    evidenceStage: IncidentMediaRecord["evidenceStage"];
    uploadedByType: IncidentMediaRecord["uploadedByType"];
    caption: string | null;
  }): Promise<IncidentMediaRecord> {
    return withWriteLock(async () => {
      const state = await readState();
      const record: IncidentMediaRecord = {
        id: crypto.randomUUID(),
        incidentId: input.incidentId,
        storagePath: input.storagePath,
        mediaType: "IMAGE",
        mimeType: input.mimeType,
        fileSizeBytes: input.fileSizeBytes,
        sha256Hash: input.sha256Hash,
        evidenceStage: input.evidenceStage,
        uploadedByType: input.uploadedByType,
        caption: input.caption,
        uploadedAt: new Date().toISOString(),
      };
      state.incidentMedia.push(record);
      await writeState(state);
      return record;
    });
  }

  async getMediaById(mediaId: string): Promise<IncidentMediaRecord | null> {
    const state = await readState();
    return state.incidentMedia.find((m) => m.id === mediaId) ?? null;
  }

  async createAnonymousAccess(input: {
    incidentId: string;
    tokenHash: string;
    tokenHint: string;
    expiresAt: string;
  }): Promise<AnonymousReportAccessRecord> {
    return withWriteLock(async () => {
      const state = await readState();
      const record: AnonymousReportAccessRecord = {
        id: crypto.randomUUID(),
        incidentId: input.incidentId,
        tokenHash: input.tokenHash,
        tokenHint: input.tokenHint,
        createdAt: new Date().toISOString(),
        expiresAt: input.expiresAt,
        revokedAt: null,
        lastAccessedAt: null,
      };
      state.anonymousAccess = state.anonymousAccess.filter(
        (a) => a.incidentId !== input.incidentId
      );
      state.anonymousAccess.push(record);
      await writeState(state);
      return record;
    });
  }

  async getAnonymousAccessByIncidentId(
    incidentId: string
  ): Promise<AnonymousReportAccessRecord | null> {
    const state = await readState();
    return (
      state.anonymousAccess.find((a) => a.incidentId === incidentId) ?? null
    );
  }

  async touchAnonymousAccess(incidentId: string): Promise<void> {
    return withWriteLock(async () => {
      const state = await readState();
      const entry = state.anonymousAccess.find(
        (a) => a.incidentId === incidentId
      );
      if (entry) {
        entry.lastAccessedAt = new Date().toISOString();
        await writeState(state);
      }
    });
  }

  async createAiAssessment(
    input: Omit<AiAssessmentRecord, "id">
  ): Promise<AiAssessmentRecord> {
    return withWriteLock(async () => {
      const state = await readState();
      const record: AiAssessmentRecord = {
        ...input,
        id: crypto.randomUUID(),
      };
      state.aiAssessments.push(record);
      await writeState(state);
      return record;
    });
  }

  async overrideAiAssessment(params: {
    assessmentId: string;
    reviewerId: string;
    reason: string;
  }): Promise<AiAssessmentRecord> {
    return withWriteLock(async () => {
      const state = await readState();
      const idx = state.aiAssessments.findIndex(
        (a) => a.id === params.assessmentId
      );
      if (idx === -1) throw new Error("AI assessment not found.");
      const updated: AiAssessmentRecord = {
        ...state.aiAssessments[idx]!,
        overriddenBy: params.reviewerId,
        overrideReason: params.reason,
        overriddenAt: new Date().toISOString(),
      };
      state.aiAssessments[idx] = updated;
      await writeState(state);
      return updated;
    });
  }

  async createCommunityConfirmation(input: {
    incidentId: string;
    confirmationType: ConfirmationType;
    note: string | null;
    mediaId: string | null;
    fingerprintHash: string;
  }): Promise<CommunityConfirmationRecord> {
    return withWriteLock(async () => {
      const state = await readState();
      const record: CommunityConfirmationRecord = {
        id: crypto.randomUUID(),
        incidentId: input.incidentId,
        confirmationType: input.confirmationType,
        note: input.note,
        mediaId: input.mediaId,
        fingerprintHash: input.fingerprintHash,
        createdAt: new Date().toISOString(),
      };
      state.communityConfirmations.push(record);
      await writeState(state);
      return record;
    });
  }

  async hasRecentCommunityConfirmation(params: {
    incidentId: string;
    fingerprintHash: string;
    confirmationType: ConfirmationType;
    withinMinutes: number;
  }): Promise<boolean> {
    const state = await readState();
    const cutoff = Date.now() - params.withinMinutes * 60 * 1000;
    return state.communityConfirmations.some(
      (c) =>
        c.incidentId === params.incidentId &&
        c.fingerprintHash === params.fingerprintHash &&
        c.confirmationType === params.confirmationType &&
        new Date(c.createdAt).getTime() >= cutoff
    );
  }

  async createOfficialSubmission(input: {
    incidentId: string;
    channel: "SP4N_LAPOR" | "PUPR_DAERAH" | "OTHER";
    submissionStatus: OfficialSubmissionStatus;
    recommendedAuthority: string;
    authorityUncertaintyNote: string;
    complaintPackage: Record<string, unknown>;
  }): Promise<OfficialSubmissionRecord> {
    return withWriteLock(async () => {
      const state = await readState();
      const now = new Date().toISOString();
      const record: OfficialSubmissionRecord = {
        id: crypto.randomUUID(),
        incidentId: input.incidentId,
        channel: input.channel,
        submissionStatus: input.submissionStatus,
        recommendedAuthority: input.recommendedAuthority,
        authorityUncertaintyNote: input.authorityUncertaintyNote,
        complaintPackage: input.complaintPackage,
        externalTicketNumber: null,
        submittedAt: null,
        submissionEvidenceMediaId: null,
        authorityResponseNote: null,
        authorityRespondedAt: null,
        createdAt: now,
        updatedAt: now,
      };
      state.officialSubmissions.push(record);
      await writeState(state);
      return record;
    });
  }

  async updateOfficialSubmission(
    submissionId: string,
    patch: Partial<{
      submissionStatus: OfficialSubmissionStatus;
      externalTicketNumber: string | null;
      submittedAt: string | null;
      submissionEvidenceMediaId: string | null;
      authorityResponseNote: string | null;
      authorityRespondedAt: string | null;
    }>
  ): Promise<OfficialSubmissionRecord> {
    return withWriteLock(async () => {
      const state = await readState();
      const idx = state.officialSubmissions.findIndex(
        (s) => s.id === submissionId
      );
      if (idx === -1) throw new Error("Pengiriman resmi tidak ditemukan.");
      const updated: OfficialSubmissionRecord = {
        ...state.officialSubmissions[idx]!,
        ...patch,
        updatedAt: new Date().toISOString(),
      };
      state.officialSubmissions[idx] = updated;
      await writeState(state);
      return updated;
    });
  }

  async getOfficialSubmissionById(
    id: string
  ): Promise<OfficialSubmissionRecord | null> {
    const state = await readState();
    return state.officialSubmissions.find((s) => s.id === id) ?? null;
  }

  async createRepairVerification(input: {
    incidentId: string;
    beforeMediaId: string;
    afterMediaId: string;
    aiAssessmentId: string | null;
    aiRecommendedOutcome: RepairVerificationRecord["aiRecommendedOutcome"];
    aiConfidence: number | null;
  }): Promise<RepairVerificationRecord> {
    return withWriteLock(async () => {
      const state = await readState();
      const record: RepairVerificationRecord = {
        id: crypto.randomUUID(),
        incidentId: input.incidentId,
        beforeMediaId: input.beforeMediaId,
        afterMediaId: input.afterMediaId,
        aiAssessmentId: input.aiAssessmentId,
        aiRecommendedOutcome: input.aiRecommendedOutcome,
        aiConfidence: input.aiConfidence,
        humanDecision: "PENDING",
        finalOutcome: null,
        overrideReason: null,
        reviewerId: null,
        reviewedAt: null,
        createdAt: new Date().toISOString(),
      };
      state.repairVerifications.push(record);
      await writeState(state);
      return record;
    });
  }

  async reviewRepairVerification(params: {
    verificationId: string;
    humanDecision: RepairVerificationRecord["humanDecision"];
    finalOutcome: RepairVerificationRecord["aiRecommendedOutcome"];
    overrideReason: string | null;
    reviewerId: string;
  }): Promise<RepairVerificationRecord> {
    return withWriteLock(async () => {
      const state = await readState();
      const idx = state.repairVerifications.findIndex(
        (v) => v.id === params.verificationId
      );
      if (idx === -1) throw new Error("Repair verification not found.");
      const updated: RepairVerificationRecord = {
        ...state.repairVerifications[idx]!,
        humanDecision: params.humanDecision,
        finalOutcome: params.finalOutcome,
        overrideReason: params.overrideReason,
        reviewerId: params.reviewerId,
        reviewedAt: new Date().toISOString(),
      };
      state.repairVerifications[idx] = updated;
      await writeState(state);
      return updated;
    });
  }

  async getRepairVerificationById(
    id: string
  ): Promise<RepairVerificationRecord | null> {
    const state = await readState();
    return state.repairVerifications.find((v) => v.id === id) ?? null;
  }

  async createRepairMonitoringCheckpoints(
    items: Array<{
      incidentId: string;
      verificationId: string | null;
      monitoringStartedAt: string;
      checkpointDay: 30 | 60 | 90;
      dueAt: string;
      checkpointStatus: RepairMonitoringRecord["checkpointStatus"];
    }>
  ): Promise<RepairMonitoringRecord[]> {
    return withWriteLock(async () => {
      const state = await readState();
      const now = new Date().toISOString();
      const created: RepairMonitoringRecord[] = items.map((item) => ({
        id: crypto.randomUUID(),
        incidentId: item.incidentId,
        verificationId: item.verificationId,
        monitoringStartedAt: item.monitoringStartedAt,
        checkpointDay: item.checkpointDay,
        dueAt: item.dueAt,
        checkpointStatus: item.checkpointStatus,
        inspectionMediaId: null,
        aiAssessmentId: null,
        notes: null,
        inspectedAt: null,
        createdAt: now,
      }));
      state.repairMonitoring.push(...created);
      await writeState(state);
      return created;
    });
  }

  async updateRepairMonitoringCheckpoint(
    checkpointId: string,
    patch: Partial<{
      checkpointStatus: RepairMonitoringRecord["checkpointStatus"];
      inspectionMediaId: string | null;
      aiAssessmentId: string | null;
      notes: string | null;
      inspectedAt: string | null;
    }>
  ): Promise<RepairMonitoringRecord> {
    return withWriteLock(async () => {
      const state = await readState();
      const idx = state.repairMonitoring.findIndex(
        (m) => m.id === checkpointId
      );
      if (idx === -1) throw new Error("Titik pemantauan tidak ditemukan.");
      const updated: RepairMonitoringRecord = {
        ...state.repairMonitoring[idx]!,
        ...patch,
      };
      state.repairMonitoring[idx] = updated;
      await writeState(state);
      return updated;
    });
  }

  async getRepairMonitoringById(
    id: string
  ): Promise<RepairMonitoringRecord | null> {
    const state = await readState();
    return state.repairMonitoring.find((m) => m.id === id) ?? null;
  }

  async createDuplicateSuggestion(input: {
    sourceIncidentId: string;
    candidateIncidentId: string;
    distanceMeters: number;
    similarityScore: number;
  }): Promise<DuplicateSuggestionRecord> {
    return withWriteLock(async () => {
      const state = await readState();
      const record: DuplicateSuggestionRecord = {
        id: crypto.randomUUID(),
        sourceIncidentId: input.sourceIncidentId,
        candidateIncidentId: input.candidateIncidentId,
        distanceMeters: input.distanceMeters,
        similarityScore: input.similarityScore,
        resolutionStatus: "PENDING",
        resolvedBy: null,
        resolvedAt: null,
        createdAt: new Date().toISOString(),
      };
      state.duplicateSuggestions.push(record);
      await writeState(state);
      return record;
    });
  }

  async resolveDuplicateSuggestion(params: {
    suggestionId: string;
    resolutionStatus: "CONFIRMED_DUPLICATE" | "DISMISSED";
    resolvedBy: string;
  }): Promise<DuplicateSuggestionRecord> {
    return withWriteLock(async () => {
      const state = await readState();
      const idx = state.duplicateSuggestions.findIndex(
        (d) => d.id === params.suggestionId
      );
      if (idx === -1) throw new Error("Duplicate suggestion not found.");
      const updated: DuplicateSuggestionRecord = {
        ...state.duplicateSuggestions[idx]!,
        resolutionStatus: params.resolutionStatus,
        resolvedBy: params.resolvedBy,
        resolvedAt: new Date().toISOString(),
      };
      state.duplicateSuggestions[idx] = updated;
      await writeState(state);
      return updated;
    });
  }

  async getDuplicateSuggestionById(
    id: string
  ): Promise<DuplicateSuggestionRecord | null> {
    const state = await readState();
    return state.duplicateSuggestions.find((d) => d.id === id) ?? null;
  }

  async appendStatusHistory(input: {
    incidentId: string;
    fromStatus: IncidentRecord["status"] | null;
    toStatus: IncidentRecord["status"];
    changedByType: StatusHistoryRecord["changedByType"];
    changedById: string | null;
    reason: string;
    metadata?: Record<string, unknown>;
  }): Promise<StatusHistoryRecord> {
    return withWriteLock(async () => {
      const state = await readState();
      const record: StatusHistoryRecord = {
        id: crypto.randomUUID(),
        incidentId: input.incidentId,
        fromStatus: input.fromStatus,
        toStatus: input.toStatus,
        changedByType: input.changedByType,
        changedById: input.changedById,
        reason: input.reason,
        metadata: input.metadata ?? {},
        createdAt: new Date().toISOString(),
      };
      state.statusHistory.push(record);
      await writeState(state);
      return record;
    });
  }

  async appendAuditLog(input: {
    actorType: AuditLogRecord["actorType"];
    actorId: string | null;
    action: string;
    targetType: string;
    targetId: string;
    metadata?: Record<string, unknown>;
    ipHash?: string | null;
  }): Promise<AuditLogRecord> {
    return withWriteLock(async () => {
      const state = await readState();
      const record: AuditLogRecord = {
        id: crypto.randomUUID(),
        actorType: input.actorType,
        actorId: input.actorId,
        action: input.action,
        targetType: input.targetType,
        targetId: input.targetId,
        metadata: input.metadata ?? {},
        ipHash: input.ipHash ?? null,
        createdAt: new Date().toISOString(),
      };
      state.auditLogs.push(record);
      await writeState(state);
      return record;
    });
  }

  async listAuditLogs(limit = 50): Promise<AuditLogRecord[]> {
    const state = await readState();
    return [...state.auditLogs]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit);
  }
}
