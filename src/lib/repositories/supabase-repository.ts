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
  PublicIncidentSummary,
  PublicPlatformStats,
  RepairMonitoringRecord,
  RepairVerificationRecord,
  StatusHistoryRecord,
} from "@/lib/domain/types";
import { createSupabaseServiceClient } from "@/lib/supabase/server";
import type {
  NearbyCandidate,
  PublicIncidentQuery,
  RoadwatchRepository,
} from "./types";

const BUCKET_NAME = "incident-evidence";

function mapIncident(row: Record<string, unknown>): IncidentRecord {
  return {
    id: String(row.id),
    incidentNumber: String(row.incident_number),
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
    locationDescription: (row.location_description as string | null) ?? null,
    roadName: (row.road_name as string | null) ?? null,
    municipality: (row.municipality as string | null) ?? null,
    damageType: row.damage_type as IncidentRecord["damageType"],
    reporterDamageType:
      (row.reporter_damage_type as IncidentRecord["reporterDamageType"]) ?? null,
    severity: row.severity as IncidentRecord["severity"],
    status: row.status as IncidentRecord["status"],
    visibility: row.visibility as IncidentRecord["visibility"],
    description: (row.description as string | null) ?? null,
    aiProcessingStatus:
      row.ai_processing_status as IncidentRecord["aiProcessingStatus"],
    mergedIntoIncidentId:
      (row.merged_into_incident_id as string | null) ?? null,
    autoDeleteAt: (row.auto_delete_at as string | null) ?? null,
    rejectionReason: (row.rejection_reason as string | null) ?? null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapMedia(row: Record<string, unknown>): IncidentMediaRecord {
  return {
    id: String(row.id),
    incidentId: String(row.incident_id),
    storagePath: String(row.storage_path),
    mediaType: "IMAGE",
    mimeType: String(row.mime_type),
    fileSizeBytes: Number(row.file_size_bytes),
    sha256Hash: String(row.sha256_hash),
    evidenceStage: row.evidence_stage as IncidentMediaRecord["evidenceStage"],
    uploadedByType: row.uploaded_by_type as IncidentMediaRecord["uploadedByType"],
    caption: (row.caption as string | null) ?? null,
    uploadedAt: String(row.uploaded_at),
  };
}

function mapAiAssessment(
  row: Record<string, unknown>,
  includeRaw = false
): AiAssessmentRecord {
  const base: AiAssessmentRecord = {
    id: String(row.id),
    incidentId: String(row.incident_id),
    assessmentKind:
      row.assessment_kind as AiAssessmentRecord["assessmentKind"],
    mediaId: (row.media_id as string | null) ?? null,
    baselineMediaId: (row.baseline_media_id as string | null) ?? null,
    provider: String(row.provider),
    modelIdentifier: String(row.model_identifier),
    processingStatus:
      row.processing_status as AiAssessmentRecord["processingStatus"],
    damageDetected:
      row.damage_detected === null ? null : Boolean(row.damage_detected),
    damageType: (row.damage_type as AiAssessmentRecord["damageType"]) ?? null,
    severity: (row.severity as AiAssessmentRecord["severity"]) ?? null,
    roadSurface: (row.road_surface as string | null) ?? null,
    safetyRisk: (row.safety_risk as string | null) ?? null,
    evidenceQuality: (row.evidence_quality as string | null) ?? null,
    confidence: row.confidence === null ? null : Number(row.confidence),
    observations: Array.isArray(row.observations)
      ? (row.observations as string[])
      : [],
    limitations: Array.isArray(row.limitations)
      ? (row.limitations as string[])
      : [],
    needsHumanReview: Boolean(row.needs_human_review),
    recommendedAction: (row.recommended_action as string | null) ?? null,
    verificationOutcome:
      (row.verification_outcome as AiAssessmentRecord["verificationOutcome"]) ??
      null,
    errorCode: (row.error_code as string | null) ?? null,
    errorMessage: (row.error_message as string | null) ?? null,
    assessedAt: String(row.assessed_at),
    overriddenBy: (row.overridden_by as string | null) ?? null,
    overrideReason: (row.override_reason as string | null) ?? null,
    overriddenAt: (row.overridden_at as string | null) ?? null,
  };
  if (includeRaw) base.rawResponse = row.raw_response;
  return base;
}

function mapOfficialSubmission(
  row: Record<string, unknown>
): OfficialSubmissionRecord {
  return {
    id: String(row.id),
    incidentId: String(row.incident_id),
    channel: row.channel as OfficialSubmissionRecord["channel"],
    submissionStatus:
      row.submission_status as OfficialSubmissionRecord["submissionStatus"],
    recommendedAuthority: String(row.recommended_authority),
    authorityUncertaintyNote: String(row.authority_uncertainty_note),
    complaintPackage:
      (row.complaint_package as Record<string, unknown>) ?? {},
    externalTicketNumber: (row.external_ticket_number as string | null) ?? null,
    submittedAt: (row.submitted_at as string | null) ?? null,
    submissionEvidenceMediaId:
      (row.submission_evidence_media_id as string | null) ?? null,
    authorityResponseNote:
      (row.authority_response_note as string | null) ?? null,
    authorityRespondedAt:
      (row.authority_responded_at as string | null) ?? null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapRepairVerification(
  row: Record<string, unknown>
): RepairVerificationRecord {
  return {
    id: String(row.id),
    incidentId: String(row.incident_id),
    beforeMediaId: String(row.before_media_id),
    afterMediaId: String(row.after_media_id),
    aiAssessmentId: (row.ai_assessment_id as string | null) ?? null,
    aiRecommendedOutcome:
      row.ai_recommended_outcome as RepairVerificationRecord["aiRecommendedOutcome"],
    aiConfidence:
      row.ai_confidence === null ? null : Number(row.ai_confidence),
    humanDecision:
      row.human_decision as RepairVerificationRecord["humanDecision"],
    finalOutcome:
      (row.final_outcome as RepairVerificationRecord["finalOutcome"]) ?? null,
    overrideReason: (row.override_reason as string | null) ?? null,
    reviewerId: (row.reviewer_id as string | null) ?? null,
    reviewedAt: (row.reviewed_at as string | null) ?? null,
    createdAt: String(row.created_at),
  };
}

function mapRepairMonitoring(
  row: Record<string, unknown>
): RepairMonitoringRecord {
  return {
    id: String(row.id),
    incidentId: String(row.incident_id),
    verificationId: (row.verification_id as string | null) ?? null,
    monitoringStartedAt: String(row.monitoring_started_at),
    checkpointDay: Number(row.checkpoint_day) as 30 | 60 | 90,
    dueAt: String(row.due_at),
    checkpointStatus:
      row.checkpoint_status as RepairMonitoringRecord["checkpointStatus"],
    inspectionMediaId: (row.inspection_media_id as string | null) ?? null,
    aiAssessmentId: (row.ai_assessment_id as string | null) ?? null,
    notes: (row.notes as string | null) ?? null,
    inspectedAt: (row.inspected_at as string | null) ?? null,
    createdAt: String(row.created_at),
  };
}

function mapStatusHistory(row: Record<string, unknown>): StatusHistoryRecord {
  return {
    id: String(row.id),
    incidentId: String(row.incident_id),
    fromStatus:
      (row.from_status as StatusHistoryRecord["fromStatus"]) ?? null,
    toStatus: row.to_status as StatusHistoryRecord["toStatus"],
    changedByType: row.changed_by_type as StatusHistoryRecord["changedByType"],
    changedById: (row.changed_by_id as string | null) ?? null,
    reason: String(row.reason),
    metadata: (row.metadata as Record<string, unknown>) ?? {},
    createdAt: String(row.created_at),
  };
}

function mapDuplicateSuggestion(
  row: Record<string, unknown>
): DuplicateSuggestionRecord {
  return {
    id: String(row.id),
    sourceIncidentId: String(row.source_incident_id),
    candidateIncidentId: String(row.candidate_incident_id),
    distanceMeters: Number(row.distance_meters),
    similarityScore: Number(row.similarity_score),
    resolutionStatus:
      row.resolution_status as DuplicateSuggestionRecord["resolutionStatus"],
    resolvedBy: (row.resolved_by as string | null) ?? null,
    resolvedAt: (row.resolved_at as string | null) ?? null,
    createdAt: String(row.created_at),
  };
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

export class SupabaseRoadwatchRepository implements RoadwatchRepository {
  private get client() {
    return createSupabaseServiceClient();
  }

  async uploadEvidenceBytes(params: {
    storagePath: string;
    buffer: Buffer;
    mimeType: string;
  }): Promise<void> {
    const { error } = await this.client.storage
      .from(BUCKET_NAME)
      .upload(params.storagePath, params.buffer, {
        contentType: params.mimeType,
        upsert: false,
      });
    if (error) throw new Error(`Storage upload failed: ${error.message}`);
  }

  async readEvidenceBytes(
    storagePath: string
  ): Promise<{ buffer: Buffer; mimeType: string } | null> {
    const { data, error } = await this.client.storage
      .from(BUCKET_NAME)
      .download(storagePath);
    if (error || !data) return null;
    const ab = await data.arrayBuffer();
    return {
      buffer: Buffer.from(ab),
      mimeType: data.type || "image/jpeg",
    };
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
    const { data, error } = await this.client
      .from("incidents")
      .insert({
        incident_number: input.incidentNumber,
        latitude: input.latitude,
        longitude: input.longitude,
        location_description: input.locationDescription,
        road_name: input.roadName,
        municipality: input.municipality,
        damage_type: input.damageType,
        reporter_damage_type: input.reporterDamageType,
        severity: input.severity,
        status: input.status,
        description: input.description,
        ai_processing_status: input.aiProcessingStatus,
      })
      .select("*")
      .single();

    if (error || !data) {
      throw new Error(`Failed creating incident: ${error?.message}`);
    }
    return mapIncident(data);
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
    const dbPatch: Record<string, unknown> = {};
    if (patch.damageType !== undefined) dbPatch.damage_type = patch.damageType;
    if (patch.severity !== undefined) dbPatch.severity = patch.severity;
    if (patch.status !== undefined) dbPatch.status = patch.status;
    if (patch.visibility !== undefined) dbPatch.visibility = patch.visibility;
    if (patch.locationDescription !== undefined)
      dbPatch.location_description = patch.locationDescription;
    if (patch.roadName !== undefined) dbPatch.road_name = patch.roadName;
    if (patch.municipality !== undefined)
      dbPatch.municipality = patch.municipality;
    if (patch.description !== undefined) dbPatch.description = patch.description;
    if (patch.aiProcessingStatus !== undefined)
      dbPatch.ai_processing_status = patch.aiProcessingStatus;
    if (patch.mergedIntoIncidentId !== undefined)
      dbPatch.merged_into_incident_id = patch.mergedIntoIncidentId;
    if (patch.autoDeleteAt !== undefined)
      dbPatch.auto_delete_at = patch.autoDeleteAt;
    if (patch.rejectionReason !== undefined)
      dbPatch.rejection_reason = patch.rejectionReason;

    const { data, error } = await this.client
      .from("incidents")
      .update(dbPatch)
      .eq("id", incidentId)
      .select("*")
      .single();

    if (error || !data) {
      throw new Error(`Failed updating incident: ${error?.message}`);
    }
    return mapIncident(data);
  }

  async deleteIncidentPermanently(incidentId: string): Promise<void> {
    const { data: mediaRows } = await this.client
      .from("incident_media")
      .select("storage_path")
      .eq("incident_id", incidentId);

    const paths = (mediaRows ?? []).map((m) => String(m.storage_path));
    if (paths.length > 0) {
      await this.client.storage.from(BUCKET_NAME).remove(paths);
    }

    const { error } = await this.client
      .from("incidents")
      .delete()
      .eq("id", incidentId);
    if (error) {
      throw new Error(`Failed deleting incident: ${error.message}`);
    }
  }

  async purgeExpiredRejectedIncidents(): Promise<number> {
    const nowIso = new Date().toISOString();
    const { data, error } = await this.client
      .from("incidents")
      .select("id")
      .eq("status", "REJECTED")
      .not("auto_delete_at", "is", null)
      .lte("auto_delete_at", nowIso);

    if (error || !data || data.length === 0) return 0;
    for (const row of data) {
      await this.deleteIncidentPermanently(String(row.id));
    }
    return data.length;
  }

  async getIncidentById(id: string): Promise<IncidentRecord | null> {
    const { data, error } = await this.client
      .from("incidents")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (error || !data) return null;
    return mapIncident(data);
  }

  async getIncidentByNumber(
    incidentNumber: string
  ): Promise<IncidentRecord | null> {
    const { data, error } = await this.client
      .from("incidents")
      .select("*")
      .eq("incident_number", incidentNumber.trim().toUpperCase())
      .maybeSingle();
    if (error || !data) return null;
    return mapIncident(data);
  }

  async listPublicIncidents(query: PublicIncidentQuery): Promise<{
    items: PublicIncidentSummary[];
    total: number;
    page: number;
    limit: number;
  }> {
    await this.purgeExpiredRejectedIncidents();
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(250, Math.max(1, query.limit ?? 25));
    const from = (page - 1) * limit;
    const to = from + limit - 1;

    let q = this.client
      .from("incidents")
      .select("*", { count: "exact" })
      .order("created_at", { ascending: false })
      .range(from, to);

    if (!query.includeAllVisibilities) {
      q = q.eq("visibility", "PUBLIC");
    }
    if (query.severity) q = q.eq("severity", query.severity);
    if (query.damageType) q = q.eq("damage_type", query.damageType);
    if (query.status) q = q.eq("status", query.status);
    if (query.bbox) {
      q = q
        .gte("longitude", query.bbox.minLng)
        .lte("longitude", query.bbox.maxLng)
        .gte("latitude", query.bbox.minLat)
        .lte("latitude", query.bbox.maxLat);
    }
    if (query.search) {
      const term = query.search.trim().replace(/[%_]/g, "");
      if (term) {
        q = q.or(
          `incident_number.ilike.%${term}%,location_description.ilike.%${term}%,road_name.ilike.%${term}%,municipality.ilike.%${term}%,description.ilike.%${term}%`
        );
      }
    }

    const { data, error, count } = await q;
    if (error) throw new Error(`Failed listing incidents: ${error.message}`);

    const rows = (data ?? []).map(mapIncident);
    const ids = rows.map((r) => r.id);

    const [mediaRes, confRes, subRes, verRes] = ids.length
      ? await Promise.all([
          this.client
            .from("incident_media")
            .select("id, incident_id, uploaded_at")
            .in("incident_id", ids)
            .order("uploaded_at", { ascending: true }),
          this.client
            .from("community_confirmations")
            .select("incident_id, confirmation_type")
            .in("incident_id", ids),
          this.client
            .from("official_submissions")
            .select("incident_id, submission_status")
            .in("incident_id", ids),
          this.client
            .from("repair_verifications")
            .select("incident_id, final_outcome, ai_recommended_outcome, created_at")
            .in("incident_id", ids)
            .order("created_at", { ascending: false }),
        ])
      : [{ data: [] }, { data: [] }, { data: [] }, { data: [] }];

    const items: PublicIncidentSummary[] = rows.map((inc) => {
      const media = (mediaRes.data ?? []).find((m) => m.incident_id === inc.id);
      const counts = emptyConfirmationCounts();
      for (const c of confRes.data ?? []) {
        if (c.incident_id === inc.id) {
          const t = c.confirmation_type as ConfirmationType;
          counts[t] = (counts[t] ?? 0) + 1;
        }
      }
      const hasOfficialSubmission = (subRes.data ?? []).some(
        (s) => s.incident_id === inc.id && s.submission_status !== "PREPARED"
      );
      const ver = (verRes.data ?? []).find((v) => v.incident_id === inc.id);
      return {
        ...inc,
        coverMediaId: media ? String(media.id) : null,
        confirmationCounts: counts,
        hasOfficialSubmission,
        latestVerificationOutcome: ver
          ? ((ver.final_outcome ??
              ver.ai_recommended_outcome) as PublicIncidentSummary["latestVerificationOutcome"])
          : null,
      };
    });

    return { items, total: count ?? items.length, page, limit };
  }

  async getIncidentDetailBundle(
    incidentId: string,
    options?: { includePrivateFields?: boolean }
  ): Promise<IncidentDetailBundle | null> {
    const incident = await this.getIncidentById(incidentId);
    if (!incident) return null;

    const [
      mediaRes,
      aiRes,
      confRes,
      subRes,
      verRes,
      monRes,
      histRes,
      dupRes,
    ] = await Promise.all([
      this.client
        .from("incident_media")
        .select("*")
        .eq("incident_id", incidentId)
        .order("uploaded_at", { ascending: true }),
      this.client
        .from("ai_assessments")
        .select("*")
        .eq("incident_id", incidentId)
        .order("assessed_at", { ascending: false }),
      this.client
        .from("community_confirmations")
        .select("id, incident_id, confirmation_type, note, media_id, created_at")
        .eq("incident_id", incidentId)
        .order("created_at", { ascending: false }),
      this.client
        .from("official_submissions")
        .select("*")
        .eq("incident_id", incidentId)
        .order("created_at", { ascending: false }),
      this.client
        .from("repair_verifications")
        .select("*")
        .eq("incident_id", incidentId)
        .order("created_at", { ascending: false }),
      this.client
        .from("repair_monitoring")
        .select("*")
        .eq("incident_id", incidentId)
        .order("checkpoint_day", { ascending: true }),
      this.client
        .from("status_history")
        .select("*")
        .eq("incident_id", incidentId)
        .order("created_at", { ascending: true }),
      this.client
        .from("duplicate_suggestions")
        .select("*")
        .eq("source_incident_id", incidentId),
    ]);

    const confirmationCounts = emptyConfirmationCounts();
    const confirmations = (confRes.data ?? []).map((c) => {
      const t = c.confirmation_type as ConfirmationType;
      confirmationCounts[t] = (confirmationCounts[t] ?? 0) + 1;
      return {
        id: String(c.id),
        incidentId: String(c.incident_id),
        confirmationType: t,
        note: (c.note as string | null) ?? null,
        mediaId: (c.media_id as string | null) ?? null,
        createdAt: String(c.created_at),
      };
    });

    return {
      incident,
      media: (mediaRes.data ?? []).map(mapMedia),
      aiAssessments: (aiRes.data ?? []).map((r) =>
        mapAiAssessment(r, Boolean(options?.includePrivateFields))
      ),
      confirmations,
      confirmationCounts,
      officialSubmissions: (subRes.data ?? []).map(mapOfficialSubmission),
      repairVerifications: (verRes.data ?? []).map(mapRepairVerification),
      repairMonitoring: (monRes.data ?? []).map(mapRepairMonitoring),
      statusHistory: (histRes.data ?? []).map(mapStatusHistory),
      duplicateSuggestions: (dupRes.data ?? []).map(mapDuplicateSuggestion),
    };
  }

  async getPublicPlatformStats(): Promise<PublicPlatformStats> {
    await this.purgeExpiredRejectedIncidents();
    const [{ data: incRows }, { data: monRows }, { data: subRows }] =
      await Promise.all([
        this.client
          .from("incidents")
          .select("id, status, severity")
          .eq("visibility", "PUBLIC"),
        this.client
          .from("repair_monitoring")
          .select("checkpoint_status")
          .in("checkpoint_status", ["SCHEDULED", "DUE"]),
        this.client
          .from("official_submissions")
          .select("incident_id")
          .neq("submission_status", "PREPARED"),
      ]);

    const pub = incRows ?? [];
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
    const escalatedSet = new Set((subRows ?? []).map((s) => String(s.incident_id)));

    return {
      totalPublished: pub.length,
      activeHazards: pub.filter((i) => activeStatuses.has(String(i.status)))
        .length,
      escalatedToAuthority: pub.filter(
        (i) =>
          escalatedSet.has(String(i.id)) ||
          ["SUBMITTED_TO_AUTHORITY", "UNDER_REVIEW", "IN_PROGRESS"].includes(
            String(i.status)
          )
      ).length,
      repairsVerified: pub.filter((i) =>
        ["VERIFIED_RESOLVED", "MONITORING_30_60_90"].includes(String(i.status))
      ).length,
      monitoringCheckpointsActive: (monRows ?? []).length,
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
    const { data, error } = await this.client.rpc("find_nearby_incidents", {
      p_lat: params.latitude,
      p_lng: params.longitude,
      p_radius_meters: params.radiusMeters,
      p_exclude_id: params.excludeIncidentId ?? null,
      p_limit: params.limit ?? 10,
    });
    if (error) {
      throw new Error(`Spatial query failed: ${error.message}`);
    }
    return (data ?? []).map((r: Record<string, unknown>) => ({
      id: String(r.id),
      incidentNumber: String(r.incident_number),
      latitude: Number(r.latitude),
      longitude: Number(r.longitude),
      damageType: r.damage_type as NearbyCandidate["damageType"],
      severity: r.severity as NearbyCandidate["severity"],
      status: r.status as NearbyCandidate["status"],
      description: (r.description as string | null) ?? null,
      locationDescription: (r.location_description as string | null) ?? null,
      createdAt: String(r.created_at),
      distanceMeters: Number(r.distance_meters),
    }));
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
    const { data, error } = await this.client
      .from("incident_media")
      .insert({
        incident_id: input.incidentId,
        storage_path: input.storagePath,
        media_type: "IMAGE",
        mime_type: input.mimeType,
        file_size_bytes: input.fileSizeBytes,
        sha256_hash: input.sha256Hash,
        evidence_stage: input.evidenceStage,
        uploaded_by_type: input.uploadedByType,
        caption: input.caption,
      })
      .select("*")
      .single();
    if (error || !data) {
      throw new Error(`Failed saving media metadata: ${error?.message}`);
    }
    return mapMedia(data);
  }

  async getMediaById(mediaId: string): Promise<IncidentMediaRecord | null> {
    const { data, error } = await this.client
      .from("incident_media")
      .select("*")
      .eq("id", mediaId)
      .maybeSingle();
    if (error || !data) return null;
    return mapMedia(data);
  }

  async createAnonymousAccess(input: {
    incidentId: string;
    tokenHash: string;
    tokenHint: string;
    expiresAt: string;
  }): Promise<AnonymousReportAccessRecord> {
    const { data, error } = await this.client
      .from("anonymous_report_access")
      .upsert(
        {
          incident_id: input.incidentId,
          token_hash: input.tokenHash,
          token_hint: input.tokenHint,
          expires_at: input.expiresAt,
          revoked_at: null,
        },
        { onConflict: "incident_id" }
      )
      .select("*")
      .single();
    if (error || !data) {
      throw new Error(`Failed storing anonymous access: ${error?.message}`);
    }
    return {
      id: String(data.id),
      incidentId: String(data.incident_id),
      tokenHash: String(data.token_hash),
      tokenHint: String(data.token_hint),
      createdAt: String(data.created_at),
      expiresAt: String(data.expires_at),
      revokedAt: (data.revoked_at as string | null) ?? null,
      lastAccessedAt: (data.last_accessed_at as string | null) ?? null,
    };
  }

  async getAnonymousAccessByIncidentId(
    incidentId: string
  ): Promise<AnonymousReportAccessRecord | null> {
    const { data, error } = await this.client
      .from("anonymous_report_access")
      .select("*")
      .eq("incident_id", incidentId)
      .maybeSingle();
    if (error || !data) return null;
    return {
      id: String(data.id),
      incidentId: String(data.incident_id),
      tokenHash: String(data.token_hash),
      tokenHint: String(data.token_hint),
      createdAt: String(data.created_at),
      expiresAt: String(data.expires_at),
      revokedAt: (data.revoked_at as string | null) ?? null,
      lastAccessedAt: (data.last_accessed_at as string | null) ?? null,
    };
  }

  async touchAnonymousAccess(incidentId: string): Promise<void> {
    await this.client
      .from("anonymous_report_access")
      .update({ last_accessed_at: new Date().toISOString() })
      .eq("incident_id", incidentId);
  }

  async createAiAssessment(
    input: Omit<AiAssessmentRecord, "id">
  ): Promise<AiAssessmentRecord> {
    const { data, error } = await this.client
      .from("ai_assessments")
      .insert({
        incident_id: input.incidentId,
        assessment_kind: input.assessmentKind,
        media_id: input.mediaId,
        baseline_media_id: input.baselineMediaId,
        provider: input.provider,
        model_identifier: input.modelIdentifier,
        processing_status: input.processingStatus,
        damage_detected: input.damageDetected,
        damage_type: input.damageType,
        severity: input.severity,
        road_surface: input.roadSurface,
        safety_risk: input.safetyRisk,
        evidence_quality: input.evidenceQuality,
        confidence: input.confidence,
        observations: input.observations,
        limitations: input.limitations,
        needs_human_review: input.needsHumanReview,
        recommended_action: input.recommendedAction,
        verification_outcome: input.verificationOutcome,
        raw_response: input.rawResponse ?? null,
        error_code: input.errorCode,
        error_message: input.errorMessage,
        assessed_at: input.assessedAt,
      })
      .select("*")
      .single();
    if (error || !data) {
      throw new Error(`Failed saving AI assessment: ${error?.message}`);
    }
    return mapAiAssessment(data);
  }

  async overrideAiAssessment(params: {
    assessmentId: string;
    reviewerId: string;
    reason: string;
  }): Promise<AiAssessmentRecord> {
    const { data, error } = await this.client
      .from("ai_assessments")
      .update({
        overridden_by: params.reviewerId,
        override_reason: params.reason,
        overridden_at: new Date().toISOString(),
      })
      .eq("id", params.assessmentId)
      .select("*")
      .single();
    if (error || !data) {
      throw new Error(`Failed overriding AI assessment: ${error?.message}`);
    }
    return mapAiAssessment(data);
  }

  async createCommunityConfirmation(input: {
    incidentId: string;
    confirmationType: ConfirmationType;
    note: string | null;
    mediaId: string | null;
    fingerprintHash: string;
  }): Promise<CommunityConfirmationRecord> {
    const { data, error } = await this.client
      .from("community_confirmations")
      .insert({
        incident_id: input.incidentId,
        confirmation_type: input.confirmationType,
        note: input.note,
        media_id: input.mediaId,
        fingerprint_hash: input.fingerprintHash,
      })
      .select("*")
      .single();
    if (error || !data) {
      throw new Error(`Failed saving confirmation: ${error?.message}`);
    }
    return {
      id: String(data.id),
      incidentId: String(data.incident_id),
      confirmationType: data.confirmation_type as ConfirmationType,
      note: (data.note as string | null) ?? null,
      mediaId: (data.media_id as string | null) ?? null,
      fingerprintHash: String(data.fingerprint_hash),
      createdAt: String(data.created_at),
    };
  }

  async hasRecentCommunityConfirmation(params: {
    incidentId: string;
    fingerprintHash: string;
    confirmationType: ConfirmationType;
    withinMinutes: number;
  }): Promise<boolean> {
    const since = new Date(
      Date.now() - params.withinMinutes * 60 * 1000
    ).toISOString();
    const { data } = await this.client
      .from("community_confirmations")
      .select("id")
      .eq("incident_id", params.incidentId)
      .eq("fingerprint_hash", params.fingerprintHash)
      .eq("confirmation_type", params.confirmationType)
      .gte("created_at", since)
      .limit(1);
    return (data ?? []).length > 0;
  }

  async createOfficialSubmission(input: {
    incidentId: string;
    channel: "SP4N_LAPOR" | "PUPR_DAERAH" | "OTHER";
    submissionStatus: OfficialSubmissionRecord["submissionStatus"];
    recommendedAuthority: string;
    authorityUncertaintyNote: string;
    complaintPackage: Record<string, unknown>;
  }): Promise<OfficialSubmissionRecord> {
    const { data, error } = await this.client
      .from("official_submissions")
      .insert({
        incident_id: input.incidentId,
        channel: input.channel,
        submission_status: input.submissionStatus,
        recommended_authority: input.recommendedAuthority,
        authority_uncertainty_note: input.authorityUncertaintyNote,
        complaint_package: input.complaintPackage,
      })
      .select("*")
      .single();
    if (error || !data) {
      throw new Error(`Failed creating official submission: ${error?.message}`);
    }
    return mapOfficialSubmission(data);
  }

  async updateOfficialSubmission(
    submissionId: string,
    patch: Partial<{
      submissionStatus: OfficialSubmissionRecord["submissionStatus"];
      externalTicketNumber: string | null;
      submittedAt: string | null;
      submissionEvidenceMediaId: string | null;
      authorityResponseNote: string | null;
      authorityRespondedAt: string | null;
    }>
  ): Promise<OfficialSubmissionRecord> {
    const dbPatch: Record<string, unknown> = {};
    if (patch.submissionStatus !== undefined)
      dbPatch.submission_status = patch.submissionStatus;
    if (patch.externalTicketNumber !== undefined)
      dbPatch.external_ticket_number = patch.externalTicketNumber;
    if (patch.submittedAt !== undefined)
      dbPatch.submitted_at = patch.submittedAt;
    if (patch.submissionEvidenceMediaId !== undefined)
      dbPatch.submission_evidence_media_id = patch.submissionEvidenceMediaId;
    if (patch.authorityResponseNote !== undefined)
      dbPatch.authority_response_note = patch.authorityResponseNote;
    if (patch.authorityRespondedAt !== undefined)
      dbPatch.authority_responded_at = patch.authorityRespondedAt;

    const { data, error } = await this.client
      .from("official_submissions")
      .update(dbPatch)
      .eq("id", submissionId)
      .select("*")
      .single();
    if (error || !data) {
      throw new Error(`Failed updating official submission: ${error?.message}`);
    }
    return mapOfficialSubmission(data);
  }

  async getOfficialSubmissionById(
    id: string
  ): Promise<OfficialSubmissionRecord | null> {
    const { data } = await this.client
      .from("official_submissions")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    return data ? mapOfficialSubmission(data) : null;
  }

  async createRepairVerification(input: {
    incidentId: string;
    beforeMediaId: string;
    afterMediaId: string;
    aiAssessmentId: string | null;
    aiRecommendedOutcome: RepairVerificationRecord["aiRecommendedOutcome"];
    aiConfidence: number | null;
  }): Promise<RepairVerificationRecord> {
    const { data, error } = await this.client
      .from("repair_verifications")
      .insert({
        incident_id: input.incidentId,
        before_media_id: input.beforeMediaId,
        after_media_id: input.afterMediaId,
        ai_assessment_id: input.aiAssessmentId,
        ai_recommended_outcome: input.aiRecommendedOutcome,
        ai_confidence: input.aiConfidence,
      })
      .select("*")
      .single();
    if (error || !data) {
      throw new Error(`Failed creating repair verification: ${error?.message}`);
    }
    return mapRepairVerification(data);
  }

  async reviewRepairVerification(params: {
    verificationId: string;
    humanDecision: RepairVerificationRecord["humanDecision"];
    finalOutcome: RepairVerificationRecord["aiRecommendedOutcome"];
    overrideReason: string | null;
    reviewerId: string;
  }): Promise<RepairVerificationRecord> {
    const { data, error } = await this.client
      .from("repair_verifications")
      .update({
        human_decision: params.humanDecision,
        final_outcome: params.finalOutcome,
        override_reason: params.overrideReason,
        reviewer_id: params.reviewerId,
        reviewed_at: new Date().toISOString(),
      })
      .eq("id", params.verificationId)
      .select("*")
      .single();
    if (error || !data) {
      throw new Error(`Failed reviewing verification: ${error?.message}`);
    }
    return mapRepairVerification(data);
  }

  async getRepairVerificationById(
    id: string
  ): Promise<RepairVerificationRecord | null> {
    const { data } = await this.client
      .from("repair_verifications")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    return data ? mapRepairVerification(data) : null;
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
    const { data, error } = await this.client
      .from("repair_monitoring")
      .insert(
        items.map((item) => ({
          incident_id: item.incidentId,
          verification_id: item.verificationId,
          monitoring_started_at: item.monitoringStartedAt,
          checkpoint_day: item.checkpointDay,
          due_at: item.dueAt,
          checkpoint_status: item.checkpointStatus,
        }))
      )
      .select("*");
    if (error || !data) {
      throw new Error(`Failed creating monitoring checkpoints: ${error?.message}`);
    }
    return data.map(mapRepairMonitoring);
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
    const dbPatch: Record<string, unknown> = {};
    if (patch.checkpointStatus !== undefined)
      dbPatch.checkpoint_status = patch.checkpointStatus;
    if (patch.inspectionMediaId !== undefined)
      dbPatch.inspection_media_id = patch.inspectionMediaId;
    if (patch.aiAssessmentId !== undefined)
      dbPatch.ai_assessment_id = patch.aiAssessmentId;
    if (patch.notes !== undefined) dbPatch.notes = patch.notes;
    if (patch.inspectedAt !== undefined) dbPatch.inspected_at = patch.inspectedAt;

    const { data, error } = await this.client
      .from("repair_monitoring")
      .update(dbPatch)
      .eq("id", checkpointId)
      .select("*")
      .single();
    if (error || !data) {
      throw new Error(`Failed updating checkpoint: ${error?.message}`);
    }
    return mapRepairMonitoring(data);
  }

  async getRepairMonitoringById(
    id: string
  ): Promise<RepairMonitoringRecord | null> {
    const { data } = await this.client
      .from("repair_monitoring")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    return data ? mapRepairMonitoring(data) : null;
  }

  async createDuplicateSuggestion(input: {
    sourceIncidentId: string;
    candidateIncidentId: string;
    distanceMeters: number;
    similarityScore: number;
  }): Promise<DuplicateSuggestionRecord> {
    const { data, error } = await this.client
      .from("duplicate_suggestions")
      .insert({
        source_incident_id: input.sourceIncidentId,
        candidate_incident_id: input.candidateIncidentId,
        distance_meters: input.distanceMeters,
        similarity_score: input.similarityScore,
      })
      .select("*")
      .single();
    if (error || !data) {
      throw new Error(`Failed saving duplicate suggestion: ${error?.message}`);
    }
    return mapDuplicateSuggestion(data);
  }

  async resolveDuplicateSuggestion(params: {
    suggestionId: string;
    resolutionStatus: "CONFIRMED_DUPLICATE" | "DISMISSED";
    resolvedBy: string;
  }): Promise<DuplicateSuggestionRecord> {
    const { data, error } = await this.client
      .from("duplicate_suggestions")
      .update({
        resolution_status: params.resolutionStatus,
        resolved_by: params.resolvedBy,
        resolved_at: new Date().toISOString(),
      })
      .eq("id", params.suggestionId)
      .select("*")
      .single();
    if (error || !data) {
      throw new Error(`Failed resolving duplicate: ${error?.message}`);
    }
    return mapDuplicateSuggestion(data);
  }

  async getDuplicateSuggestionById(
    id: string
  ): Promise<DuplicateSuggestionRecord | null> {
    const { data } = await this.client
      .from("duplicate_suggestions")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    return data ? mapDuplicateSuggestion(data) : null;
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
    const { data, error } = await this.client
      .from("status_history")
      .insert({
        incident_id: input.incidentId,
        from_status: input.fromStatus,
        to_status: input.toStatus,
        changed_by_type: input.changedByType,
        changed_by_id: input.changedById,
        reason: input.reason,
        metadata: input.metadata ?? {},
      })
      .select("*")
      .single();
    if (error || !data) {
      throw new Error(`Failed appending status history: ${error?.message}`);
    }
    return mapStatusHistory(data);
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
    const { data, error } = await this.client
      .from("audit_logs")
      .insert({
        actor_type: input.actorType,
        actor_id: input.actorId,
        action: input.action,
        target_type: input.targetType,
        target_id: input.targetId,
        metadata: input.metadata ?? {},
        ip_hash: input.ipHash ?? null,
      })
      .select("*")
      .single();
    if (error || !data) {
      throw new Error(`Failed appending audit log: ${error?.message}`);
    }
    return {
      id: String(data.id),
      actorType: data.actor_type as AuditLogRecord["actorType"],
      actorId: (data.actor_id as string | null) ?? null,
      action: String(data.action),
      targetType: String(data.target_type),
      targetId: String(data.target_id),
      metadata: (data.metadata as Record<string, unknown>) ?? {},
      ipHash: (data.ip_hash as string | null) ?? null,
      createdAt: String(data.created_at),
    };
  }

  async listAuditLogs(limit = 50): Promise<AuditLogRecord[]> {
    const { data, error } = await this.client
      .from("audit_logs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(limit);
    if (error) throw new Error(`Failed loading audit logs: ${error.message}`);
    return (data ?? []).map((row) => ({
      id: String(row.id),
      actorType: row.actor_type as AuditLogRecord["actorType"],
      actorId: (row.actor_id as string | null) ?? null,
      action: String(row.action),
      targetType: String(row.target_type),
      targetId: String(row.target_id),
      metadata: (row.metadata as Record<string, unknown>) ?? {},
      ipHash: (row.ip_hash as string | null) ?? null,
      createdAt: String(row.created_at),
    }));
  }
}
