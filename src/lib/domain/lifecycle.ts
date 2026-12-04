import type {
  ActorType,
  AiProcessingStatus,
  CheckpointStatus,
  DamageCategory,
  EvidenceStage,
  HumanReviewDecision,
  IncidentStatus,
  IncidentVisibility,
  OfficialSubmissionStatus,
  SeverityLevel,
  VerificationOutcome,
} from "./types";

/**
 * Controlled status transition map.
 * Enforces MataJalan lifecycle rules:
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
      `Transisi status insiden tidak valid dari ${from} ke ${to}.`
    );
  }
}

export const STATUS_LABELS: Record<IncidentStatus, string> = {
  SUBMITTED: "Dikirim",
  PROCESSING: "Diproses",
  PENDING_AI_REVIEW: "Menunggu Tinjauan AI / Manual",
  PUBLISHED: "Bahaya Dipublikasikan",
  READY_FOR_SUBMISSION: "Keluhan Disiapkan",
  SUBMITTED_TO_AUTHORITY: "Dikirim ke Instansi",
  UNDER_REVIEW: "Ditinjau Instansi",
  IN_PROGRESS: "Perbaikan Berlangsung",
  REPAIR_CLAIMED: "Klaim Perbaikan",
  VERIFICATION_PENDING: "Menunggu Verifikasi",
  MONITORING_30_60_90: "Pemantauan 30/60/90 hari",
  VERIFIED_RESOLVED: "Terverifikasi Selesai",
  NEEDS_MORE_EVIDENCE: "Butuh Bukti Tambahan",
  PARTIALLY_REPAIRED: "Diperbaiki Sebagian",
  RECURRENCE: "Kerusakan Berulang",
  DUPLICATE: "Duplikat Digabung",
  REJECTED: "Ditolak",
};

export const DAMAGE_CATEGORY_LABELS: Record<DamageCategory, string> = {
  POTHOLE: "Lubang Jalan",
  ALLIGATOR_CRACKING: "Retak Buaya",
  LONGITUDINAL_CRACK: "Retak Memanjang",
  TRANSVERSE_CRACK: "Retak Melintang",
  RUTTING: "Alur / Ambles Roda",
  SURFACE_DETERIORATION: "Kerusakan Permukaan",
  FLOODING: "Banjir Jalan / Drainase Rusak",
  ROAD_COLLAPSE: "Jalan Ambles / Sinkhole",
  OTHER: "Kerusakan Jalan Lainnya",
  UNVERIFIABLE: "Bukti Tidak Dapat Diverifikasi",
};

export const SEVERITY_LABELS: Record<SeverityLevel, string> = {
  LOW: "Rendah",
  MEDIUM: "Sedang",
  HIGH: "Tinggi",
  CRITICAL: "Kritis",
};

export const VERIFICATION_OUTCOME_LABELS: Record<VerificationOutcome, string> = {
  REPAIRED: "Diperbaiki",
  PARTIALLY_REPAIRED: "Diperbaiki Sebagian",
  STILL_DAMAGED: "Masih Rusak",
  RECURRENCE: "Kerusakan Berulang",
  UNVERIFIABLE: "Tidak Dapat Diverifikasi",
};

export const VISIBILITY_LABELS: Record<IncidentVisibility, string> = {
  PUBLIC: "Publik",
  HIDDEN: "Disembunyikan",
  FLAGGED: "Ditandai",
};

export const EVIDENCE_STAGE_LABELS: Record<EvidenceStage, string> = {
  INITIAL: "Bukti Awal",
  ADDITIONAL: "Bukti Tambahan",
  SUBMISSION_PROOF: "Bukti Pengiriman",
  REPAIR_CLAIM: "Klaim Perbaikan",
  CHECKPOINT_30: "Pemantauan Hari 30",
  CHECKPOINT_60: "Pemantauan Hari 60",
  CHECKPOINT_90: "Pemantauan Hari 90",
};

export const HUMAN_REVIEW_DECISION_LABELS: Record<
  HumanReviewDecision,
  string
> = {
  PENDING: "Menunggu",
  ACCEPTED: "Diterima",
  OVERRIDDEN: "Ditimpa",
  MORE_PHOTOS_REQUESTED: "Diminta Foto Tambahan",
  REJECTED: "Ditolak",
};

export const OFFICIAL_SUBMISSION_STATUS_LABELS: Record<
  OfficialSubmissionStatus,
  string
> = {
  PREPARED: "Disiapkan",
  SUBMITTED_BY_USER: "Dikirim oleh Pelapor",
  EVIDENCE_RECEIVED: "Bukti Diterima",
  AUTHORITY_RESPONDED: "Instansi Merespons",
};

export const CHECKPOINT_STATUS_LABELS: Record<CheckpointStatus, string> = {
  SCHEDULED: "Terjadwal",
  DUE: "Jatuh Tempo",
  INSPECTED_GOOD: "Diperiksa — Kondisi Baik",
  RECURRENCE_DETECTED: "Kerusakan Berulang Terdeteksi",
  INSUFFICIENT_EVIDENCE: "Bukti Tidak Cukup",
  MISSED: "Terlewat",
};

export const EVIDENCE_QUALITY_LABELS: Record<string, string> = {
  GOOD: "Baik",
  FAIR: "Cukup",
  POOR: "Buruk",
  UNUSABLE: "Tidak Dapat Digunakan",
  UNKNOWN: "Tidak Diketahui",
};

export const AI_PROCESSING_STATUS_LABELS: Record<AiProcessingStatus, string> = {
  PENDING: "Menunggu",
  COMPLETED: "Selesai",
  FAILED: "Gagal",
  SKIPPED_NO_CONFIG: "Dilewati (Konfigurasi Tidak Ada)",
};

export const ACTOR_TYPE_LABELS: Record<ActorType, string> = {
  SYSTEM: "Sistem",
  ANONYMOUS_REPORTER: "Pelapor Anonim",
  COMMUNITY: "Komunitas",
  ADMIN: "Admin",
};

export const AUDIT_ACTION_LABELS: Record<string, string> = {
  COMMUNITY_CONFIRMATION: "Konfirmasi Komunitas",
  REPAIR_VERIFICATION_REVIEWED: "Tinjauan Verifikasi Perbaikan",
  ADMIN_MODERATED_INCIDENT: "Moderasi Insiden oleh Admin",
  DUPLICATE_RESOLVED: "Duplikat Diselesaikan",
  AUTHORITY_RESPONSE_RECORDED: "Respons Instansi Dicatat",
};

export const DUPLICATE_RESOLUTION_LABELS: Record<
  "PENDING" | "CONFIRMED_DUPLICATE" | "DISMISSED",
  string
> = {
  PENDING: "Menunggu",
  CONFIRMED_DUPLICATE: "Duplikat Terkonfirmasi",
  DISMISSED: "Diabaikan",
};

export function getNextRecommendedAction(status: IncidentStatus): string {
  switch (status) {
    case "SUBMITTED":
    case "PROCESSING":
      return "Menunggu triase fotografis awal dan publikasi.";
    case "PENDING_AI_REVIEW":
      return "Penilaian visi otomatis sedang menunggu atau dalam antrean tinjauan manusia. Warga tetap dapat memeriksa dan menambahkan bukti.";
    case "PUBLISHED":
      return "Buat paket keluhan resmi SP4N-LAPOR! dan kirimkan kepada instansi jalan yang bertanggung jawab.";
    case "READY_FOR_SUBMISSION":
      return "Paket keluhan sudah disiapkan. Kirim melalui SP4N-LAPOR! dan kembali dengan nomor tiket referensi Anda.";
    case "SUBMITTED_TO_AUTHORITY":
      return "Laporan resmi tercatat. Pantau respons instansi dan kirim foto tindak lanjut jika kondisi jalan memburuk.";
    case "UNDER_REVIEW":
    case "IN_PROGRESS":
      return "Pantau progres lapangan dan ambil bukti sebelum-sesudah setelah pekerjaan selesai.";
    case "REPAIR_CLAIMED":
    case "VERIFICATION_PENDING":
      return "Unggah foto jalan terkini di lokasi yang sama untuk memverifikasi apakah perbaikan telah mengatasi kerusakan.";
    case "MONITORING_30_60_90":
      return "Lengkapi pemeriksaan kondisi terjadwal hari ke-30, 60, dan 90 dengan bukti foto.";
    case "PARTIALLY_REPAIRED":
      return "Masih ada kerusakan tersisa. Eskalasi bukti tindak lanjut atau buka kembali pelacakan keluhan resmi.";
    case "RECURRENCE":
      return "Kerusakan muncul kembali setelah perbaikan. Eskalasi bukti kerusakan berulang kepada instansi jalan.";
    case "NEEDS_MORE_EVIDENCE":
      return "Unggah foto yang lebih jelas dan cukup cahaya yang menunjukkan bahaya jalan serta konteks sekitarnya.";
    case "VERIFIED_RESOLVED":
      return "Perbaikan terverifikasi. Terus laporkan jika kerusakan permukaan muncul kembali.";
    case "DUPLICATE":
      return "Laporan ini ditautkan ke catatan insiden terdekat yang sudah ada.";
    case "REJECTED":
      return "Laporan tidak memenuhi kriteria bukti bahaya publik.";
  }
}
