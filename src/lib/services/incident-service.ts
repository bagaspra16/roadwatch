import {
  analyzeRoadDamageImage,
  compareRepairEvidenceImages,
} from "@/lib/ai/groq-vision";
import {
  assertValidStatusTransition,
  canTransitionStatus,
  DAMAGE_CATEGORY_LABELS,
  getNextRecommendedAction,
  SEVERITY_LABELS,
} from "@/lib/domain/lifecycle";
import type {
  AiAssessmentRecord,
  ConfirmationType,
  DamageCategory,
  EvidenceStage,
  HumanReviewDecision,
  IncidentDetailBundle,
  IncidentRecord,
  IncidentStatus,
  IncidentVisibility,
  OfficialSubmissionRecord,
  RepairMonitoringRecord,
  RepairVerificationRecord,
  SeverityLevel,
  VerificationOutcome,
} from "@/lib/domain/types";
import { getAppUrl } from "@/lib/env";
import { reverseGeocodeWithOsm } from "@/lib/geo/osm";
import {
  buildGoogleMapsLink,
  buildOpenStreetMapLink,
  computeTextJaccardSimilarity,
  isValidCoordinates,
  recommendRoadAuthority,
} from "@/lib/geo/spatial";
import { getRepository } from "@/lib/repositories";
import {
  generateIncidentNumber,
  generatePrivateAccessToken,
  getTokenHint,
  hashAccessToken,
  hashFingerprint,
  normalizeAccessToken,
  verifyAccessTokenHash,
} from "@/lib/security/tokens";
import {
  buildStoragePath,
  type ValidatedImageUpload,
} from "@/lib/security/upload";

export const AUTO_DELETE_REJECTED_MS = 60 * 1000; // 1 minute

export interface SubmitIncidentInput {
  image: ValidatedImageUpload;
  latitude: number;
  longitude: number;
  locationDescription?: string | null;
  roadName?: string | null;
  municipality?: string | null;
  description?: string | null;
  reporterDamageType?: DamageCategory | null;
  ipHash?: string | null;
  autoDeleteDelayMs?: number;
}

export interface SubmitIncidentResult {
  incident: IncidentRecord;
  privateAccessToken: string; // Displayed once; never persisted in plaintext
  tokenHint: string;
  publicUrl: string;
  aiAssessment: AiAssessmentRecord;
  autoRejected: boolean;
  autoDeleteAt: string | null;
  autoDeleteInSeconds: number | null;
  rejectionReason: string | null;
  nearbyDuplicates: Array<{
    incidentNumber: string;
    distanceMeters: number;
    damageType: DamageCategory;
    status: IncidentStatus;
    similarityScore: number;
  }>;
}

export async function submitAnonymousIncident(
  input: SubmitIncidentInput
): Promise<SubmitIncidentResult> {
  if (!isValidCoordinates(input.latitude, input.longitude)) {
    throw new Error("Koordinat geografis yang valid (lintang dan bujur) diperlukan.");
  }

  const repo = getRepository();
  const incidentNumber = generateIncidentNumber();
  const rawToken = generatePrivateAccessToken();
  const tokenHash = hashAccessToken(rawToken);
  const tokenHint = getTokenHint(rawToken);
  const expiresAt = new Date(
    Date.now() + 730 * 24 * 60 * 60 * 1000
  ).toISOString(); // 2 years

  // 1. Persist incident immediately BEFORE AI so AI failures never lose reports
  // Also curate missing road/district metadata automatically from OpenStreetMap Nominatim (no API key needed)
  let curatedRoadName = input.roadName?.trim() || null;
  let curatedMunicipality = input.municipality?.trim() || null;
  let curatedLocationDesc = input.locationDescription?.trim() || null;

  if (
    !process.env.VITEST &&
    (!curatedRoadName || !curatedMunicipality || !curatedLocationDesc)
  ) {
    const osm = await reverseGeocodeWithOsm(input.latitude, input.longitude);
    if (osm) {
      if (!curatedRoadName && osm.roadName) curatedRoadName = osm.roadName;
      if (!curatedMunicipality && osm.municipality)
        curatedMunicipality = osm.municipality;
      if (!curatedLocationDesc) {
        curatedLocationDesc =
          [osm.roadName, osm.subDistrict, osm.municipality]
            .filter(Boolean)
            .join(", ") || osm.displayName;
      }
    }
  }

  const initialDamageType: DamageCategory =
    input.reporterDamageType ?? "OTHER";

  const incident = await repo.createIncident({
    incidentNumber,
    latitude: input.latitude,
    longitude: input.longitude,
    locationDescription: curatedLocationDesc,
    roadName: curatedRoadName,
    municipality: curatedMunicipality,
    damageType: initialDamageType,
    reporterDamageType: input.reporterDamageType ?? null,
    severity: "MEDIUM",
    status: "SUBMITTED",
    description: input.description?.trim() || null,
    aiProcessingStatus: "PENDING",
  });

  await repo.appendStatusHistory({
    incidentId: incident.id,
    fromStatus: null,
    toStatus: "SUBMITTED",
    changedByType: "ANONYMOUS_REPORTER",
    changedById: null,
    reason: "Anonymous citizen report submitted.",
  });

  await repo.createAnonymousAccess({
    incidentId: incident.id,
    tokenHash,
    tokenHint,
    expiresAt,
  });

  // 2. Upload initial photograph
  const storagePath = buildStoragePath(
    incident.id,
    "INITIAL",
    input.image.extension
  );
  await repo.uploadEvidenceBytes({
    storagePath,
    buffer: input.image.buffer,
    mimeType: input.image.mimeType,
  });

  const media = await repo.createIncidentMedia({
    incidentId: incident.id,
    storagePath,
    mimeType: input.image.mimeType,
    fileSizeBytes: input.image.fileSizeBytes,
    sha256Hash: input.image.sha256Hash,
    evidenceStage: "INITIAL",
    uploadedByType: "ANONYMOUS_REPORTER",
    caption: "Initial citizen damage photograph",
  });

  // 3. Spatial duplicate detection (PostGIS in Supabase, Haversine in local mode)
  const nearby = await repo.findNearbyIncidents({
    latitude: input.latitude,
    longitude: input.longitude,
    radiusMeters: 75,
    excludeIncidentId: incident.id,
    limit: 5,
  });

  const nearbyDuplicates: SubmitIncidentResult["nearbyDuplicates"] = [];
  for (const cand of nearby) {
    const descSim = computeTextJaccardSimilarity(
      input.description,
      cand.description
    );
    const sameCat =
      input.reporterDamageType && input.reporterDamageType === cand.damageType
        ? 0.25
        : 0;
    const distScore = Math.max(0, 1 - cand.distanceMeters / 75) * 0.6;
    const similarityScore = Math.min(
      1,
      Math.round((distScore + sameCat + descSim * 0.25) * 1000) / 1000
    );

    if (cand.distanceMeters <= 50 || similarityScore >= 0.4) {
      await repo.createDuplicateSuggestion({
        sourceIncidentId: incident.id,
        candidateIncidentId: cand.id,
        distanceMeters: cand.distanceMeters,
        similarityScore,
      });
      nearbyDuplicates.push({
        incidentNumber: cand.incidentNumber,
        distanceMeters: cand.distanceMeters,
        damageType: cand.damageType,
        status: cand.status,
        similarityScore,
      });
    }
  }

  // 4. Transition to PROCESSING and invoke Groq Qwen Vision safely
  await repo.updateIncident(incident.id, { status: "PROCESSING" });

  const aiResult = await analyzeRoadDamageImage({
    imageBuffer: input.image.buffer,
    mimeType: input.image.mimeType,
    reporterHintCategory: input.reporterDamageType,
    reporterDescription: input.description,
  });

  let finalIncident = incident;
  let aiAssessment: AiAssessmentRecord;
  let autoRejected = false;
  let autoDeleteAt: string | null = null;
  let autoDeleteInSeconds: number | null = null;
  let rejectionReason: string | null = null;

  if (aiResult.status === "COMPLETED" && aiResult.parsed) {
    const p = aiResult.parsed;
    const isOffTopic = p.is_road_context === false;
    rejectionReason = isOffTopic
      ? p.rejection_reason ||
        "Foto yang diunggah tidak menunjukkan infrastruktur jalan atau kerusakan jalan."
      : null;

    aiAssessment = await repo.createAiAssessment({
      incidentId: incident.id,
      assessmentKind: "INITIAL_DAMAGE",
      mediaId: media.id,
      baselineMediaId: null,
      provider: "groq",
      modelIdentifier: aiResult.modelIdentifier,
      processingStatus: "COMPLETED",
      damageDetected: isOffTopic ? false : p.damage_detected,
      damageType: isOffTopic ? "UNVERIFIABLE" : p.damage_type,
      severity: p.severity,
      roadSurface: p.road_surface,
      safetyRisk: p.safety_risk,
      evidenceQuality: p.evidence_quality,
      confidence: p.confidence,
      observations: p.observations,
      limitations: p.limitations,
      needsHumanReview: isOffTopic ? false : p.needs_human_review,
      recommendedAction: isOffTopic
        ? "Pengiriman ditolak otomatis: unggah foto kerusakan jalan yang jelas."
        : p.recommended_action,
      verificationOutcome: null,
      rawResponse: aiResult.rawResponse,
      errorCode: null,
      errorMessage: null,
      assessedAt: aiResult.assessedAt,
      overriddenBy: null,
      overrideReason: null,
      overriddenAt: null,
    });

    if (isOffTopic) {
      autoRejected = true;
      const delayMs = input.autoDeleteDelayMs ?? AUTO_DELETE_REJECTED_MS;
      autoDeleteInSeconds = Math.max(1, Math.round(delayMs / 1000));
      autoDeleteAt = new Date(Date.now() + delayMs).toISOString();

      finalIncident = await repo.updateIncident(incident.id, {
        damageType: "UNVERIFIABLE",
        status: "REJECTED",
        visibility: "HIDDEN",
        aiProcessingStatus: "COMPLETED",
        autoDeleteAt,
        rejectionReason,
      });

      await repo.appendStatusHistory({
        incidentId: incident.id,
        fromStatus: "PROCESSING",
        toStatus: "REJECTED",
        changedByType: "SYSTEM",
        changedById: null,
        reason: `Gambar di luar topik ditolak otomatis (${aiResult.modelIdentifier}): ${rejectionReason} Dijadwalkan dihapus permanen dalam ${autoDeleteInSeconds} detik.`,
      });

      const timer = setTimeout(() => {
        repo.deleteIncidentPermanently(finalIncident.id).catch(() => {});
      }, delayMs);
      if (typeof timer.unref === "function") timer.unref();
    } else {
      const nextStatus: IncidentStatus =
        p.damage_type === "UNVERIFIABLE" || (!p.damage_detected && p.needs_human_review)
          ? "PENDING_AI_REVIEW"
          : "PUBLISHED";

      finalIncident = await repo.updateIncident(incident.id, {
        damageType:
          p.damage_type === "UNVERIFIABLE" && input.reporterDamageType
            ? input.reporterDamageType
            : p.damage_type,
        severity: p.severity,
        status: nextStatus,
        aiProcessingStatus: "COMPLETED",
      });

      await repo.appendStatusHistory({
        incidentId: incident.id,
        fromStatus: "PROCESSING",
        toStatus: nextStatus,
        changedByType: "SYSTEM",
        changedById: null,
        reason:
          nextStatus === "PUBLISHED"
            ? `Triase visi AI selesai (${aiResult.modelIdentifier}). Insiden dipublikasikan ke registri bahaya.`
            : `Visi AI menandai bukti untuk tinjauan manusia (${aiResult.modelIdentifier}).`,
      });
    }
  } else {
    // AI unavailable, rate-limited, unconfigured, or invalid output -> never lose report!
    aiAssessment = await repo.createAiAssessment({
      incidentId: incident.id,
      assessmentKind: "INITIAL_DAMAGE",
      mediaId: media.id,
      baselineMediaId: null,
      provider: "groq",
      modelIdentifier: aiResult.modelIdentifier,
      processingStatus: "FAILED",
      damageDetected: null,
      damageType: null,
      severity: null,
      roadSurface: null,
      safetyRisk: null,
      evidenceQuality: null,
      confidence: null,
      observations: [],
      limitations: [
        "Analisis visi otomatis tidak selesai; diantrekan untuk tinjauan manusia/tertunda.",
      ],
      needsHumanReview: true,
      recommendedAction: "Tinjau foto yang dikirim secara manual.",
      verificationOutcome: null,
      rawResponse: aiResult.rawResponse,
      errorCode: aiResult.errorCode,
      errorMessage: aiResult.errorMessage,
      assessedAt: aiResult.assessedAt,
      overriddenBy: null,
      overrideReason: null,
      overriddenAt: null,
    });

    finalIncident = await repo.updateIncident(incident.id, {
      status: "PENDING_AI_REVIEW",
      aiProcessingStatus:
        aiResult.status === "SKIPPED_NO_CONFIG" ? "SKIPPED_NO_CONFIG" : "FAILED",
    });

    await repo.appendStatusHistory({
      incidentId: incident.id,
      fromStatus: "PROCESSING",
      toStatus: "PENDING_AI_REVIEW",
      changedByType: "SYSTEM",
      changedById: null,
      reason:
        aiResult.status === "SKIPPED_NO_CONFIG"
          ? "Laporan disimpan tanpa triase AI (kredensial Groq belum dikonfigurasi). Diantrekan untuk tinjauan."
          : `Laporan disimpan dengan aman setelah kesalahan penyedia AI (${aiResult.errorCode ?? "TIDAK DIKETAHUI"}). Diantrekan untuk tinjauan.`,
    });
  }

  await repo.appendAuditLog({
    actorType: "ANONYMOUS_REPORTER",
    actorId: null,
    action: autoRejected ? "INCIDENT_AUTO_REJECTED_OFF_TOPIC" : "INCIDENT_CREATED",
    targetType: "incident",
    targetId: finalIncident.id,
    metadata: {
      incidentNumber: finalIncident.incidentNumber,
      aiStatus: finalIncident.aiProcessingStatus,
      autoRejected,
      autoDeleteAt,
      nearbyMatches: nearbyDuplicates.length,
    },
    ipHash: input.ipHash ?? null,
  });

  return {
    incident: finalIncident,
    privateAccessToken: rawToken,
    tokenHint,
    publicUrl: `${getAppUrl()}/incidents/${finalIncident.incidentNumber}`,
    aiAssessment,
    autoRejected,
    autoDeleteAt,
    autoDeleteInSeconds,
    rejectionReason,
    nearbyDuplicates,
  };
}

export async function purgeExpiredRejectedIncidents(): Promise<number> {
  const repo = getRepository();
  return repo.purgeExpiredRejectedIncidents();
}

export async function verifyAnonymousReportAccess(params: {
  incidentNumber: string;
  accessToken: string;
}): Promise<{ incident: IncidentRecord; bundle: IncidentDetailBundle }> {
  const repo = getRepository();
  const incident = await repo.getIncidentByNumber(params.incidentNumber);
  if (!incident) {
    throw new Error("ID Insiden atau kode akses tidak valid.");
  }

  const access = await repo.getAnonymousAccessByIncidentId(incident.id);
  if (!access || access.revokedAt) {
    throw new Error("ID Insiden atau kode akses tidak valid.");
  }

  if (new Date(access.expiresAt).getTime() < Date.now()) {
    throw new Error("Kode akses privat ini telah kedaluwarsa.");
  }

  const normalized = normalizeAccessToken(params.accessToken);
  if (!verifyAccessTokenHash(normalized, access.tokenHash)) {
    throw new Error("ID Insiden atau kode akses tidak valid.");
  }

  await repo.touchAnonymousAccess(incident.id);
  const bundle = await repo.getIncidentDetailBundle(incident.id);
  if (!bundle) {
    throw new Error("Catatan insiden tidak dapat dimuat.");
  }

  return { incident, bundle };
}

export async function addEvidenceToIncident(params: {
  incidentId: string;
  image: ValidatedImageUpload;
  stage: EvidenceStage;
  uploadedByType: "ANONYMOUS_REPORTER" | "COMMUNITY" | "ADMIN";
  caption?: string | null;
}): Promise<{ media: Awaited<ReturnType<ReturnType<typeof getRepository>["createIncidentMedia"]>> }> {
  const repo = getRepository();
  const incident = await repo.getIncidentById(params.incidentId);
  if (!incident) throw new Error("Insiden tidak ditemukan.");

  const storagePath = buildStoragePath(
    incident.id,
    params.stage,
    params.image.extension
  );
  await repo.uploadEvidenceBytes({
    storagePath,
    buffer: params.image.buffer,
    mimeType: params.image.mimeType,
  });

  const media = await repo.createIncidentMedia({
    incidentId: incident.id,
    storagePath,
    mimeType: params.image.mimeType,
    fileSizeBytes: params.image.fileSizeBytes,
    sha256Hash: params.image.sha256Hash,
    evidenceStage: params.stage,
    uploadedByType: params.uploadedByType,
    caption: params.caption?.trim() || null,
  });

  // If incident was NEEDS_MORE_EVIDENCE and reporter adds new evidence, return to PUBLISHED/PENDING_AI_REVIEW
  if (incident.status === "NEEDS_MORE_EVIDENCE") {
    const target: IncidentStatus = "PUBLISHED";
    await repo.updateIncident(incident.id, { status: target });
    await repo.appendStatusHistory({
      incidentId: incident.id,
      fromStatus: incident.status,
      toStatus: target,
      changedByType: params.uploadedByType,
      changedById: null,
      reason: "Bukti foto tambahan diunggah.",
    });
  }

  return { media };
}

export async function submitCommunityConfirmation(params: {
  incidentNumber: string;
  confirmationType: ConfirmationType;
  note?: string | null;
  clientIdentifier: string;
  image?: ValidatedImageUpload | null;
}) {
  const repo = getRepository();
  const incident = await repo.getIncidentByNumber(params.incidentNumber);
  if (!incident || incident.visibility !== "PUBLIC") {
    throw new Error("Insiden publik tidak ditemukan.");
  }

  const fingerprintHash = hashFingerprint(params.clientIdentifier);
  const recentDuplicate = await repo.hasRecentCommunityConfirmation({
    incidentId: incident.id,
    fingerprintHash,
    confirmationType: params.confirmationType,
    withinMinutes: 15,
  });

  if (recentDuplicate) {
    throw new Error(
      "You already submitted this confirmation type for this incident recently. Please wait 15 minutes before repeating."
    );
  }

  let mediaId: string | null = null;
  if (params.image) {
    const stage: EvidenceStage =
      params.confirmationType === "APPEARS_REPAIRED"
        ? "REPAIR_CLAIM"
        : "ADDITIONAL";
    const storagePath = buildStoragePath(
      incident.id,
      stage,
      params.image.extension
    );
    await repo.uploadEvidenceBytes({
      storagePath,
      buffer: params.image.buffer,
      mimeType: params.image.mimeType,
    });
    const media = await repo.createIncidentMedia({
      incidentId: incident.id,
      storagePath,
      mimeType: params.image.mimeType,
      fileSizeBytes: params.image.fileSizeBytes,
      sha256Hash: params.image.sha256Hash,
      evidenceStage: stage,
      uploadedByType: "COMMUNITY",
      caption: params.note?.trim() || `Community update: ${params.confirmationType}`,
    });
    mediaId = media.id;
  }

  const confirmation = await repo.createCommunityConfirmation({
    incidentId: incident.id,
    confirmationType: params.confirmationType,
    note: params.note?.trim() || null,
    mediaId,
    fingerprintHash,
  });

  // Note: If community indicates appears repaired AND attaches photo, do NOT mark VERIFIED_RESOLVED!
  // Prompt rule: "A report must not be marked VERIFIED_RESOLVED solely because a repair has been claimed."
  if (
    params.confirmationType === "APPEARS_REPAIRED" &&
    mediaId &&
    canTransitionStatus(incident.status, "REPAIR_CLAIMED")
  ) {
    await repo.updateIncident(incident.id, { status: "REPAIR_CLAIMED" });
    await repo.appendStatusHistory({
      incidentId: incident.id,
      fromStatus: incident.status,
      toStatus: "REPAIR_CLAIMED",
      changedByType: "COMMUNITY",
      changedById: null,
      reason:
        "Community member reported apparent repair with photographic evidence. Pending independent verification.",
    });
  }

  await repo.appendAuditLog({
    actorType: "COMMUNITY",
    actorId: null,
    action: "COMMUNITY_CONFIRMATION",
    targetType: "incident",
    targetId: incident.id,
    metadata: { confirmationType: params.confirmationType, hasPhoto: Boolean(mediaId) },
    ipHash: fingerprintHash,
  });

  return confirmation;
}

export async function prepareOfficialComplaintPackage(params: {
  incidentNumber: string;
  channel?: "SP4N_LAPOR" | "PUPR_DAERAH" | "OTHER";
}): Promise<OfficialSubmissionRecord> {
  const repo = getRepository();
  const incident = await repo.getIncidentByNumber(params.incidentNumber);
  if (!incident) throw new Error("Insiden tidak ditemukan.");

  const bundle = await repo.getIncidentDetailBundle(incident.id);
  if (!bundle) throw new Error("Detail insiden tidak tersedia.");

  const authority = recommendRoadAuthority({
    roadName: incident.roadName,
    municipality: incident.municipality,
    locationDescription: incident.locationDescription,
  });

  const latestAi = bundle.aiAssessments[0] ?? null;
  const preparedAt = new Date().toISOString();

  const packagePayload = {
    incidentNumber: incident.incidentNumber,
    preparedAt,
    coordinates: {
      latitude: incident.latitude,
      longitude: incident.longitude,
      googleMapsUrl: buildGoogleMapsLink(incident.latitude, incident.longitude),
      openStreetMapUrl: buildOpenStreetMapLink(
        incident.latitude,
        incident.longitude
      ),
    },
    locationDescription: incident.locationDescription,
    roadName: incident.roadName,
    municipality: incident.municipality,
    damageCategory: DAMAGE_CATEGORY_LABELS[incident.damageType],
    damageCategoryCode: incident.damageType,
    visualSeverity: SEVERITY_LABELS[incident.severity],
    severityCode: incident.severity,
    description: incident.description,
    initialEvidenceCount: bundle.media.filter(
      (m) => m.evidenceStage === "INITIAL" || m.evidenceStage === "ADDITIONAL"
    ).length,
    evidenceUrls: bundle.media.map(
      (m) => `${getAppUrl()}/api/media/${m.id}`
    ),
    aiAssessmentSummary: latestAi
      ? {
          modelIdentifier: latestAi.modelIdentifier,
          assessedAt: latestAi.assessedAt,
          observations: latestAi.observations,
          limitations: latestAi.limitations,
          recommendedAction: latestAi.recommendedAction,
          disclaimer:
            "Triase visual AI hanya berupa ringkasan bantu dan bukan inspeksi teknik sipil tersertifikasi.",
        }
      : {
          status: "PENDING_OR_UNAVAILABLE",
          statusLabel: "Menunggu atau Tidak Tersedia",
          limitations: ["Penilaian AI otomatis belum selesai."],
        },
    communityConfirmations: bundle.confirmationCounts,
    recommendedAuthority: authority.recommendedAuthority,
    authorityUncertaintyNote: authority.uncertaintyNote,
    publicRecordUrl: `${getAppUrl()}/incidents/${incident.incidentNumber}`,
    formattedComplaintText: buildFormattedComplaintText(
      incident,
      authority,
      latestAi,
      bundle.confirmationCounts
    ),
  };

  const submission = await repo.createOfficialSubmission({
    incidentId: incident.id,
    channel: params.channel ?? "SP4N_LAPOR",
    submissionStatus: "PREPARED",
    recommendedAuthority: authority.recommendedAuthority,
    authorityUncertaintyNote: authority.uncertaintyNote,
    complaintPackage: packagePayload,
  });

  if (
    incident.status === "PUBLISHED" ||
    incident.status === "PENDING_AI_REVIEW"
  ) {
    if (canTransitionStatus(incident.status, "READY_FOR_SUBMISSION")) {
      await repo.updateIncident(incident.id, {
        status: "READY_FOR_SUBMISSION",
      });
      await repo.appendStatusHistory({
        incidentId: incident.id,
        fromStatus: incident.status,
        toStatus: "READY_FOR_SUBMISSION",
        changedByType: "SYSTEM",
        changedById: null,
        reason:
          "Paket keluhan resmi terstruktur telah disiapkan untuk pengiriman terbantu SP4N-LAPOR!.",
      });
    }
  }

  return submission;
}

function buildFormattedComplaintText(
  incident: IncidentRecord,
  authority: ReturnType<typeof recommendRoadAuthority>,
  ai: AiAssessmentRecord | null,
  counts: Record<ConfirmationType, number>
): string {
  return [
    `LAPORAN KERUSAKAN JALAN — MATAJALAN (${incident.incidentNumber})`,
    `Tanggal Persiapan Laporan: ${new Date().toISOString().slice(0, 10)}`,
    `Kategori Kerusakan: ${DAMAGE_CATEGORY_LABELS[incident.damageType]}`,
    `Tingkat Keparahan Visual (Indikatif): ${SEVERITY_LABELS[incident.severity]}`,
    `Koordinat GPS: ${incident.latitude.toFixed(6)}, ${incident.longitude.toFixed(6)}`,
    `Lokasi: ${[incident.roadName, incident.municipality, incident.locationDescription].filter(Boolean).join(" — ") || "Lihat peta koordinat"}`,
    `Tautan Peta: ${buildGoogleMapsLink(incident.latitude, incident.longitude)}`,
    `Tautan Bukti Publik MataJalan: ${getAppUrl()}/incidents/${incident.incidentNumber}`,
    "",
    `Deskripsi Pelapor:`,
    incident.description || "(Tidak ada catatan tambahan pelapor)",
    "",
    `Ringkasan Observasi Visual AI (Non-Sertifikasi Teknik):`,
    ai && ai.observations.length > 0
      ? ai.observations.map((o) => `- ${o}`).join("\n")
      : "- Menunggu verifikasi visual manual",
    `Keterbatasan: ${ai?.limitations.join("; ") || "Penilaian kedalaman & struktur jalan tidak dapat dipastikan hanya dari foto."}`,
    `Rekomendasi AI: ${ai?.recommendedAction ?? "Menunggu penilaian visual manual"}`,
    "",
    `Konfirmasi Komunitas: Masih rusak (${counts.STILL_DAMAGED}), Memburuk (${counts.WORSENING})`,
    `Rekomendasi Instansi Tujuan: ${authority.recommendedAuthority}`,
    `Catatan Yurisdiksi: ${authority.uncertaintyNote}`,
  ].join("\n");
}

export async function recordOfficialSubmissionReference(params: {
  submissionId: string;
  externalTicketNumber?: string | null;
  submittedAt?: string | null;
  evidenceImage?: ValidatedImageUpload | null;
  actorType: "ANONYMOUS_REPORTER" | "ADMIN";
  actorId?: string | null;
}): Promise<OfficialSubmissionRecord> {
  const repo = getRepository();
  const existing = await repo.getOfficialSubmissionById(params.submissionId);
  if (!existing) throw new Error("Catatan pengiriman resmi tidak ditemukan.");

  const incident = await repo.getIncidentById(existing.incidentId);
  if (!incident) throw new Error("Insiden induk tidak ditemukan.");

  let evidenceMediaId = existing.submissionEvidenceMediaId;
  if (params.evidenceImage) {
    const storagePath = buildStoragePath(
      incident.id,
      "SUBMISSION_PROOF",
      params.evidenceImage.extension
    );
    await repo.uploadEvidenceBytes({
      storagePath,
      buffer: params.evidenceImage.buffer,
      mimeType: params.evidenceImage.mimeType,
    });
    const media = await repo.createIncidentMedia({
      incidentId: incident.id,
      storagePath,
      mimeType: params.evidenceImage.mimeType,
      fileSizeBytes: params.evidenceImage.fileSizeBytes,
      sha256Hash: params.evidenceImage.sha256Hash,
      evidenceStage: "SUBMISSION_PROOF",
      uploadedByType: params.actorType,
      caption: "Bukti konfirmasi pengiriman SP4N-LAPOR!",
    });
    evidenceMediaId = media.id;
  }

  const hasTicketOrProof = Boolean(
    params.externalTicketNumber?.trim() || evidenceMediaId
  );

  // Prompt rule: "Never display an official submission as completed unless the reporter or authorized operator provides supporting evidence."
  const nextSubStatus = evidenceMediaId
    ? "EVIDENCE_RECEIVED"
    : params.externalTicketNumber?.trim()
      ? "SUBMITTED_BY_USER"
      : existing.submissionStatus;

  if (!hasTicketOrProof) {
    throw new Error(
      "Masukkan nomor tiket/referensi resmi atau unggah bukti konfirmasi pengiriman."
    );
  }

  const updated = await repo.updateOfficialSubmission(existing.id, {
    submissionStatus: nextSubStatus,
    externalTicketNumber:
      params.externalTicketNumber?.trim() || existing.externalTicketNumber,
    submittedAt: params.submittedAt || new Date().toISOString(),
    submissionEvidenceMediaId: evidenceMediaId,
  });

  if (canTransitionStatus(incident.status, "SUBMITTED_TO_AUTHORITY")) {
    await repo.updateIncident(incident.id, {
      status: "SUBMITTED_TO_AUTHORITY",
    });
    await repo.appendStatusHistory({
      incidentId: incident.id,
      fromStatus: incident.status,
      toStatus: "SUBMITTED_TO_AUTHORITY",
      changedByType: params.actorType,
      changedById: params.actorId ?? null,
      reason: `Referensi resmi SP4N-LAPOR! tercatat (${updated.externalTicketNumber ?? "bukti tangkapan layar dilampirkan"}).`,
    });
  }

  return updated;
}

export async function submitRepairVerificationEvidence(params: {
  incidentNumber: string;
  image: ValidatedImageUpload;
  uploadedByType: "ANONYMOUS_REPORTER" | "COMMUNITY" | "ADMIN";
  actorId?: string | null;
  notes?: string | null;
}): Promise<{
  verification: RepairVerificationRecord;
  aiAssessment: AiAssessmentRecord;
}> {
  const repo = getRepository();
  const incident = await repo.getIncidentByNumber(params.incidentNumber);
  if (!incident) throw new Error("Insiden tidak ditemukan.");

  const bundle = await repo.getIncidentDetailBundle(incident.id);
  if (!bundle || bundle.media.length === 0) {
    throw new Error("Foto dasar awal tidak ditemukan; tidak dapat membandingkan.");
  }

  const beforeMedia =
    bundle.media.find((m) => m.evidenceStage === "INITIAL") ?? bundle.media[0]!;
  const beforeBytes = await repo.readEvidenceBytes(beforeMedia.storagePath);
  if (!beforeBytes) {
    throw new Error("Data foto dasar tidak dapat dibaca dari penyimpanan.");
  }

  const afterStoragePath = buildStoragePath(
    incident.id,
    "REPAIR_CLAIM",
    params.image.extension
  );
  await repo.uploadEvidenceBytes({
    storagePath: afterStoragePath,
    buffer: params.image.buffer,
    mimeType: params.image.mimeType,
  });

  const afterMedia = await repo.createIncidentMedia({
    incidentId: incident.id,
    storagePath: afterStoragePath,
    mimeType: params.image.mimeType,
    fileSizeBytes: params.image.fileSizeBytes,
    sha256Hash: params.image.sha256Hash,
    evidenceStage: "REPAIR_CLAIM",
    uploadedByType: params.uploadedByType,
    caption: params.notes?.trim() || "Foto sesudah untuk verifikasi perbaikan",
  });

  const aiResult = await compareRepairEvidenceImages({
    beforeBuffer: beforeBytes.buffer,
    beforeMimeType: beforeBytes.mimeType,
    afterBuffer: params.image.buffer,
    afterMimeType: params.image.mimeType,
    originalDamageType: incident.damageType,
    notes: params.notes,
  });

  const recommendedOutcome: VerificationOutcome =
    aiResult.status === "COMPLETED" && aiResult.parsed
      ? aiResult.parsed.verification_outcome
      : "UNVERIFIABLE";

  const aiAssessment = await repo.createAiAssessment({
    incidentId: incident.id,
    assessmentKind: "REPAIR_COMPARISON",
    mediaId: afterMedia.id,
    baselineMediaId: beforeMedia.id,
    provider: "groq",
    modelIdentifier: aiResult.modelIdentifier,
    processingStatus:
      aiResult.status === "COMPLETED" ? "COMPLETED" : "FAILED",
    damageDetected:
      recommendedOutcome === "STILL_DAMAGED" ||
      recommendedOutcome === "RECURRENCE" ||
      recommendedOutcome === "PARTIALLY_REPAIRED",
    damageType: incident.damageType,
    severity: null,
    roadSurface: null,
    safetyRisk: null,
    evidenceQuality: aiResult.parsed?.evidence_quality ?? null,
    confidence: aiResult.parsed?.confidence ?? null,
    observations: aiResult.parsed?.observations ?? [],
    limitations:
      aiResult.parsed?.limitations ?? [
        "Perbandingan sebelum/sesudah otomatis tidak selesai; diperlukan tinjauan manusia.",
      ],
    needsHumanReview: true,
    recommendedAction:
      aiResult.parsed?.recommended_action ??
      "Peninjau manusia harus membandingkan gambar sebelum dan sesudah.",
    verificationOutcome: recommendedOutcome,
    rawResponse: aiResult.rawResponse,
    errorCode: aiResult.errorCode,
    errorMessage: aiResult.errorMessage,
    assessedAt: aiResult.assessedAt,
    overriddenBy: null,
    overrideReason: null,
    overriddenAt: null,
  });

  const verification = await repo.createRepairVerification({
    incidentId: incident.id,
    beforeMediaId: beforeMedia.id,
    afterMediaId: afterMedia.id,
    aiAssessmentId: aiAssessment.id,
    aiRecommendedOutcome: recommendedOutcome,
    aiConfidence: aiAssessment.confidence,
  });

  if (canTransitionStatus(incident.status, "VERIFICATION_PENDING")) {
    await repo.updateIncident(incident.id, { status: "VERIFICATION_PENDING" });
    await repo.appendStatusHistory({
      incidentId: incident.id,
      fromStatus: incident.status,
      toStatus: "VERIFICATION_PENDING",
      changedByType: params.uploadedByType,
      changedById: params.actorId ?? null,
      reason: `Foto verifikasi perbaikan dikirim. Rekomendasi awal AI: ${recommendedOutcome}. Menunggu audit manusia.`,
    });
  }

  return { verification, aiAssessment };
}

export async function adminReviewRepairVerification(params: {
  verificationId: string;
  humanDecision: Exclude<HumanReviewDecision, "PENDING">;
  finalOutcome: VerificationOutcome;
  overrideReason?: string | null;
  reviewerId: string;
}): Promise<{
  verification: RepairVerificationRecord;
  checkpointsCreated: RepairMonitoringRecord[];
}> {
  const repo = getRepository();
  const verification = await repo.getRepairVerificationById(
    params.verificationId
  );
  if (!verification) throw new Error("Verifikasi perbaikan tidak ditemukan.");

  if (
    params.humanDecision === "OVERRIDDEN" &&
    (!params.overrideReason || params.overrideReason.trim().length < 5)
  ) {
    throw new Error("Alasan penimpaan yang jelas wajib diisi saat menimpa hasil AI.");
  }

  const incident = await repo.getIncidentById(verification.incidentId);
  if (!incident) throw new Error("Insiden tidak ditemukan.");

  const updated = await repo.reviewRepairVerification({
    verificationId: verification.id,
    humanDecision: params.humanDecision,
    finalOutcome: params.finalOutcome,
    overrideReason: params.overrideReason?.trim() || null,
    reviewerId: params.reviewerId,
  });

  let nextStatus: IncidentStatus = incident.status;
  let checkpointsCreated: RepairMonitoringRecord[] = [];

  if (params.humanDecision === "MORE_PHOTOS_REQUESTED" || params.humanDecision === "REJECTED") {
    nextStatus = "NEEDS_MORE_EVIDENCE";
  } else if (params.finalOutcome === "REPAIRED") {
    nextStatus = "MONITORING_30_60_90";
    // Start 30/60/90-day monitoring clock from this verified repair event
    const startedAt = new Date();
    const days: Array<30 | 60 | 90> = [30, 60, 90];
    checkpointsCreated = await repo.createRepairMonitoringCheckpoints(
      days.map((day) => ({
        incidentId: incident.id,
        verificationId: verification.id,
        monitoringStartedAt: startedAt.toISOString(),
        checkpointDay: day,
        dueAt: new Date(
          startedAt.getTime() + day * 24 * 60 * 60 * 1000
        ).toISOString(),
        checkpointStatus: "SCHEDULED",
      }))
    );
  } else if (params.finalOutcome === "PARTIALLY_REPAIRED") {
    nextStatus = "PARTIALLY_REPAIRED";
  } else if (params.finalOutcome === "RECURRENCE") {
    nextStatus = "RECURRENCE";
  } else if (params.finalOutcome === "STILL_DAMAGED") {
    nextStatus = "PUBLISHED";
  }

  if (nextStatus !== incident.status && canTransitionStatus(incident.status, nextStatus)) {
    await repo.updateIncident(incident.id, { status: nextStatus });
    await repo.appendStatusHistory({
      incidentId: incident.id,
      fromStatus: incident.status,
      toStatus: nextStatus,
      changedByType: "ADMIN",
      changedById: params.reviewerId,
      reason: `Audit perbaikan oleh admin (${params.humanDecision}): hasil akhir ${params.finalOutcome}${params.overrideReason ? ` — ${params.overrideReason}` : ""}`,
    });
  }

  await repo.appendAuditLog({
    actorType: "ADMIN",
    actorId: params.reviewerId,
    action: "REPAIR_VERIFICATION_REVIEWED",
    targetType: "repair_verification",
    targetId: verification.id,
    metadata: {
      humanDecision: params.humanDecision,
      finalOutcome: params.finalOutcome,
      checkpointsCreated: checkpointsCreated.length,
    },
  });

  return { verification: updated, checkpointsCreated };
}

export async function inspectMonitoringCheckpoint(params: {
  checkpointId: string;
  image: ValidatedImageUpload;
  notes?: string | null;
  uploadedByType: "ANONYMOUS_REPORTER" | "COMMUNITY" | "ADMIN";
  actorId?: string | null;
}): Promise<{
  checkpoint: RepairMonitoringRecord;
  aiAssessment: AiAssessmentRecord;
}> {
  const repo = getRepository();
  const checkpoint = await repo.getRepairMonitoringById(params.checkpointId);
  if (!checkpoint) throw new Error("Titik pemantauan tidak ditemukan.");

  const incident = await repo.getIncidentById(checkpoint.incidentId);
  if (!incident) throw new Error("Insiden tidak ditemukan.");

  const bundle = await repo.getIncidentDetailBundle(incident.id);
  const baseline =
    bundle?.media.find((m) => m.evidenceStage === "INITIAL") ??
    bundle?.media[0];
  if (!baseline) throw new Error("Gambar dasar tidak tersedia.");

  const baselineBytes = await repo.readEvidenceBytes(baseline.storagePath);
  if (!baselineBytes) throw new Error("Data gambar dasar hilang.");

  const stage: EvidenceStage =
    checkpoint.checkpointDay === 30
      ? "CHECKPOINT_30"
      : checkpoint.checkpointDay === 60
        ? "CHECKPOINT_60"
        : "CHECKPOINT_90";

  const storagePath = buildStoragePath(
    incident.id,
    stage,
    params.image.extension
  );
  await repo.uploadEvidenceBytes({
    storagePath,
    buffer: params.image.buffer,
    mimeType: params.image.mimeType,
  });

  const inspectionMedia = await repo.createIncidentMedia({
    incidentId: incident.id,
    storagePath,
    mimeType: params.image.mimeType,
    fileSizeBytes: params.image.fileSizeBytes,
    sha256Hash: params.image.sha256Hash,
    evidenceStage: stage,
    uploadedByType: params.uploadedByType,
    caption:
      params.notes?.trim() ||
      `Foto pemeriksaan lanjutan hari ke-${checkpoint.checkpointDay}`,
  });

  const aiResult = await compareRepairEvidenceImages({
    beforeBuffer: baselineBytes.buffer,
    beforeMimeType: baselineBytes.mimeType,
    afterBuffer: params.image.buffer,
    afterMimeType: params.image.mimeType,
    originalDamageType: incident.damageType,
    notes: params.notes,
  });

  const outcome: VerificationOutcome =
    aiResult.status === "COMPLETED" && aiResult.parsed
      ? aiResult.parsed.verification_outcome
      : "UNVERIFIABLE";

  const aiAssessment = await repo.createAiAssessment({
    incidentId: incident.id,
    assessmentKind: "REPAIR_COMPARISON",
    mediaId: inspectionMedia.id,
    baselineMediaId: baseline.id,
    provider: "groq",
    modelIdentifier: aiResult.modelIdentifier,
    processingStatus: aiResult.status === "COMPLETED" ? "COMPLETED" : "FAILED",
    damageDetected: outcome === "RECURRENCE" || outcome === "STILL_DAMAGED",
    damageType: incident.damageType,
    severity: null,
    roadSurface: null,
    safetyRisk: null,
    evidenceQuality: aiResult.parsed?.evidence_quality ?? null,
    confidence: aiResult.parsed?.confidence ?? null,
    observations: aiResult.parsed?.observations ?? [],
    limitations: aiResult.parsed?.limitations ?? [
      "Titik pemantauan lanjutan memerlukan konfirmasi manusia.",
    ],
    needsHumanReview: true,
    recommendedAction:
      aiResult.parsed?.recommended_action ?? "Tinjau foto titik pemantauan.",
    verificationOutcome: outcome,
    rawResponse: aiResult.rawResponse,
    errorCode: aiResult.errorCode,
    errorMessage: aiResult.errorMessage,
    assessedAt: aiResult.assessedAt,
    overriddenBy: null,
    overrideReason: null,
    overriddenAt: null,
  });

  const checkpointStatus =
    outcome === "REPAIRED"
      ? "INSPECTED_GOOD"
      : outcome === "RECURRENCE" ||
          outcome === "STILL_DAMAGED" ||
          outcome === "PARTIALLY_REPAIRED"
        ? "RECURRENCE_DETECTED"
        : "INSUFFICIENT_EVIDENCE";

  const updatedCheckpoint = await repo.updateRepairMonitoringCheckpoint(
    checkpoint.id,
    {
      checkpointStatus,
      inspectionMediaId: inspectionMedia.id,
      aiAssessmentId: aiAssessment.id,
      notes: params.notes?.trim() || null,
      inspectedAt: new Date().toISOString(),
    }
  );

  if (
    checkpointStatus === "RECURRENCE_DETECTED" &&
    canTransitionStatus(incident.status, "RECURRENCE")
  ) {
    await repo.updateIncident(incident.id, { status: "RECURRENCE" });
    await repo.appendStatusHistory({
      incidentId: incident.id,
      fromStatus: incident.status,
      toStatus: "RECURRENCE",
      changedByType: params.uploadedByType,
      changedById: params.actorId ?? null,
      reason: `Kerusakan berulang terdeteksi saat pemeriksaan pemantauan hari ke-${checkpoint.checkpointDay}.`,
    });
  } else if (
    checkpoint.checkpointDay === 90 &&
    checkpointStatus === "INSPECTED_GOOD" &&
    canTransitionStatus(incident.status, "VERIFIED_RESOLVED")
  ) {
    await repo.updateIncident(incident.id, { status: "VERIFIED_RESOLVED" });
    await repo.appendStatusHistory({
      incidentId: incident.id,
      fromStatus: incident.status,
      toStatus: "VERIFIED_RESOLVED",
      changedByType: params.uploadedByType,
      changedById: params.actorId ?? null,
      reason: "Titik pemantauan perbaikan publik hari ke-90 terverifikasi dalam kondisi baik.",
    });
  }

  return { checkpoint: updatedCheckpoint, aiAssessment };
}

export async function adminModerateIncident(params: {
  incidentId: string;
  adminId: string;
  status?: IncidentStatus;
  damageType?: DamageCategory;
  severity?: SeverityLevel;
  visibility?: IncidentVisibility;
  locationDescription?: string | null;
  roadName?: string | null;
  municipality?: string | null;
  reason: string;
  overrideAssessmentId?: string;
}): Promise<IncidentRecord> {
  const repo = getRepository();
  const existing = await repo.getIncidentById(params.incidentId);
  if (!existing) throw new Error("Insiden tidak ditemukan.");
  if (!params.reason || params.reason.trim().length < 4) {
    throw new Error("Alasan moderasi wajib diisi untuk kebutuhan audit.");
  }

  if (params.status && params.status !== existing.status) {
    assertValidStatusTransition(existing.status, params.status);
  }

  const patch: Parameters<typeof repo.updateIncident>[1] = {};
  if (params.status !== undefined) patch.status = params.status;
  if (params.damageType !== undefined) patch.damageType = params.damageType;
  if (params.severity !== undefined) patch.severity = params.severity;
  if (params.visibility !== undefined) patch.visibility = params.visibility;
  if (params.locationDescription !== undefined)
    patch.locationDescription = params.locationDescription;
  if (params.roadName !== undefined) patch.roadName = params.roadName;
  if (params.municipality !== undefined) patch.municipality = params.municipality;

  const updated = await repo.updateIncident(existing.id, patch);

  if (params.overrideAssessmentId) {
    await repo.overrideAiAssessment({
      assessmentId: params.overrideAssessmentId,
      reviewerId: params.adminId,
      reason: params.reason.trim(),
    });
  }

  if (params.status && params.status !== existing.status) {
    await repo.appendStatusHistory({
      incidentId: existing.id,
      fromStatus: existing.status,
      toStatus: params.status,
      changedByType: "ADMIN",
      changedById: params.adminId,
      reason: params.reason.trim(),
    });
  }

  await repo.appendAuditLog({
    actorType: "ADMIN",
    actorId: params.adminId,
    action: "ADMIN_MODERATED_INCIDENT",
    targetType: "incident",
    targetId: existing.id,
    metadata: {
      changes: patch,
      reason: params.reason.trim(),
    },
  });

  return updated;
}

export async function adminResolveDuplicate(params: {
  suggestionId: string;
  resolutionStatus: "CONFIRMED_DUPLICATE" | "DISMISSED";
  adminId: string;
}) {
  const repo = getRepository();
  const suggestion = await repo.getDuplicateSuggestionById(params.suggestionId);
  if (!suggestion) throw new Error("Saran duplikat tidak ditemukan.");

  const resolved = await repo.resolveDuplicateSuggestion({
    suggestionId: suggestion.id,
    resolutionStatus: params.resolutionStatus,
    resolvedBy: params.adminId,
  });

  if (params.resolutionStatus === "CONFIRMED_DUPLICATE") {
    const source = await repo.getIncidentById(suggestion.sourceIncidentId);
    if (source && canTransitionStatus(source.status, "DUPLICATE")) {
      await repo.updateIncident(source.id, {
        status: "DUPLICATE",
        mergedIntoIncidentId: suggestion.candidateIncidentId,
      });
      await repo.appendStatusHistory({
        incidentId: source.id,
        fromStatus: source.status,
        toStatus: "DUPLICATE",
        changedByType: "ADMIN",
        changedById: params.adminId,
        reason: `Digabungkan sebagai duplikat dari insiden terdekat yang sudah ada.`,
        metadata: { candidateIncidentId: suggestion.candidateIncidentId },
      });
    }
  }

  await repo.appendAuditLog({
    actorType: "ADMIN",
    actorId: params.adminId,
    action: "DUPLICATE_RESOLVED",
    targetType: "duplicate_suggestion",
    targetId: suggestion.id,
    metadata: { resolutionStatus: params.resolutionStatus },
  });

  return resolved;
}

export async function adminRecordAuthorityResponse(params: {
  submissionId: string;
  adminId: string;
  authorityResponseNote: string;
  nextIncidentStatus?: "UNDER_REVIEW" | "IN_PROGRESS" | "REPAIR_CLAIMED";
}) {
  const repo = getRepository();
  const sub = await repo.getOfficialSubmissionById(params.submissionId);
  if (!sub) throw new Error("Pengiriman resmi tidak ditemukan.");

  const updated = await repo.updateOfficialSubmission(sub.id, {
    submissionStatus: "AUTHORITY_RESPONDED",
    authorityResponseNote: params.authorityResponseNote.trim(),
    authorityRespondedAt: new Date().toISOString(),
  });

  const incident = await repo.getIncidentById(sub.incidentId);
  if (
    incident &&
    params.nextIncidentStatus &&
    canTransitionStatus(incident.status, params.nextIncidentStatus)
  ) {
    await repo.updateIncident(incident.id, {
      status: params.nextIncidentStatus,
    });
    await repo.appendStatusHistory({
      incidentId: incident.id,
      fromStatus: incident.status,
      toStatus: params.nextIncidentStatus,
      changedByType: "ADMIN",
      changedById: params.adminId,
      reason: `Respons instansi tercatat: ${params.authorityResponseNote.trim()}`,
    });
  }

  await repo.appendAuditLog({
    actorType: "ADMIN",
    actorId: params.adminId,
    action: "AUTHORITY_RESPONSE_RECORDED",
    targetType: "official_submission",
    targetId: sub.id,
    metadata: { nextIncidentStatus: params.nextIncidentStatus ?? null },
  });

  return updated;
}

export { getNextRecommendedAction };
