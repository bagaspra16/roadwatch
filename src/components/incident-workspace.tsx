"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Camera,
  Check,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileText,
  History,
  Image as ImageIcon,
  Lock,
  MapPin,
  ShieldCheck,
  ThumbsUp,
  Upload,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  CategoryBadge,
  SeverityBadge,
  StatusBadge,
  VerificationOutcomeBadge,
} from "@/components/ui/status-badges";
import {
  ACTOR_TYPE_LABELS,
  AI_PROCESSING_STATUS_LABELS,
  CHECKPOINT_STATUS_LABELS,
  DAMAGE_CATEGORY_LABELS,
  DUPLICATE_RESOLUTION_LABELS,
  EVIDENCE_QUALITY_LABELS,
  EVIDENCE_STAGE_LABELS,
  getNextRecommendedAction,
  HUMAN_REVIEW_DECISION_LABELS,
  OFFICIAL_SUBMISSION_STATUS_LABELS,
  STATUS_LABELS,
} from "@/lib/domain/lifecycle";
import type {
  ConfirmationType,
  IncidentDetailBundle,
} from "@/lib/domain/types";
import {
  buildGoogleMapsLink,
  buildOpenStreetMapLink,
} from "@/lib/geo/spatial";
import { cn, formatCoords, formatDateTime, formatShortDate } from "@/lib/utils";

const CONFIRMATION_LABELS: Record<ConfirmationType, string> = {
  STILL_DAMAGED: "Konfirmasi Masih Rusak",
  WORSENING: "Laporkan Memburuk",
  APPEARS_REPAIRED: "Tampak Diperbaiki",
  FLAG_INACCURATE: "Tandai Tidak Akurat",
  FLAG_DUPLICATE: "Tandai Duplikat",
};

type WorkspaceTab = "overview" | "escalation" | "repair" | "audit";

export function IncidentWorkspace({
  initialBundle,
  canEditAsReporter = false,
}: {
  initialBundle: IncidentDetailBundle;
  canEditAsReporter?: boolean;
}) {
  const router = useRouter();
  const [bundle, setBundle] = useState<IncidentDetailBundle>(initialBundle);
  const { incident } = bundle;
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("overview");

  const [notice, setNotice] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Community confirmation state
  const [confirmType, setConfirmType] =
    useState<ConfirmationType>("STILL_DAMAGED");
  const [confirmNote, setConfirmNote] = useState("");
  const [confirmPhoto, setConfirmPhoto] = useState<File | null>(null);
  const [confirming, setConfirming] = useState(false);

  // Additional evidence upload
  const [extraPhoto, setExtraPhoto] = useState<File | null>(null);
  const [extraCaption, setExtraCaption] = useState("");
  const [uploadingExtra, setUploadingExtra] = useState(false);

  // SP4N-LAPOR! escalation state
  const [preparingComplaint, setPreparingComplaint] = useState(false);
  const [copiedComplaint, setCopiedComplaint] = useState(false);
  const [ticketNumber, setTicketNumber] = useState("");
  const [submittedDate, setSubmittedDate] = useState(() =>
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date())
  );
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [savingTicket, setSavingTicket] = useState(false);

  // Repair verification state
  const [repairPhoto, setRepairPhoto] = useState<File | null>(null);
  const [repairNotes, setRepairNotes] = useState("");
  const [verifyingRepair, setVerifyingRepair] = useState(false);

  // Monitoring checkpoint inspection
  const [checkpointFiles, setCheckpointFiles] = useState<
    Record<string, File | null>
  >({});
  const [checkpointNotes, setCheckpointNotes] = useState<
    Record<string, string>
  >({});
  const [submittingCheckpointId, setSubmittingCheckpointId] = useState<
    string | null
  >(null);

  async function refreshBundle() {
    const res = await fetch(`/api/incidents/${incident.incidentNumber}`);
    if (res.ok) {
      const fresh = (await res.json()) as IncidentDetailBundle;
      setBundle(fresh);
    }
    router.refresh();
  }

  async function handleCommunitySubmit(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    setConfirming(true);
    try {
      const fd = new FormData();
      fd.append("confirmationType", confirmType);
      if (confirmNote.trim()) fd.append("note", confirmNote.trim());
      if (confirmPhoto) fd.append("image", confirmPhoto);

      const res = await fetch(
        `/api/incidents/${incident.incidentNumber}/confirm`,
        {
          method: "POST",
          body: fd,
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal mengirim konfirmasi.");
      setConfirmNote("");
      setConfirmPhoto(null);
      setNotice({
        type: "success",
        text: "Validasi komunitas tercatat dengan stempel waktu.",
      });
      await refreshBundle();
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Gagal mencatat pembaruan.",
      });
    } finally {
      setConfirming(false);
    }
  }

  async function handleUploadExtraEvidence(e: React.FormEvent) {
    e.preventDefault();
    if (!extraPhoto) return;
    setNotice(null);
    setUploadingExtra(true);
    try {
      const fd = new FormData();
      fd.append("image", extraPhoto);
      if (extraCaption.trim()) fd.append("caption", extraCaption.trim());

      const res = await fetch(
        `/api/incidents/${incident.incidentNumber}/evidence`,
        {
          method: "POST",
          body: fd,
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal mengunggah foto.");
      setExtraPhoto(null);
      setExtraCaption("");
      setNotice({
        type: "success",
        text: "Bukti foto tambahan ditambahkan ke catatan insiden.",
      });
      await refreshBundle();
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Unggahan gagal.",
      });
    } finally {
      setUploadingExtra(false);
    }
  }

  async function handlePrepareComplaint() {
    setNotice(null);
    setPreparingComplaint(true);
    try {
      const res = await fetch(
        `/api/incidents/${incident.incidentNumber}/official-submissions`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ channel: "SP4N_LAPOR" }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal menyiapkan paket.");
      setNotice({
        type: "success",
        text: "Paket keluhan SP4N-LAPOR! terstruktur telah disiapkan.",
      });
      await refreshBundle();
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Gagal menyiapkan paket.",
      });
    } finally {
      setPreparingComplaint(false);
    }
  }

  async function handleRecordSubmissionRef(
    e: React.FormEvent,
    submissionId: string
  ) {
    e.preventDefault();
    setNotice(null);
    setSavingTicket(true);
    try {
      const fd = new FormData();
      if (ticketNumber.trim())
        fd.append("externalTicketNumber", ticketNumber.trim());
      if (submittedDate) fd.append("submittedAt", new Date(submittedDate).toISOString());
      if (proofFile) fd.append("evidence", proofFile);

      const res = await fetch(`/api/official-submissions/${submissionId}`, {
        method: "PATCH",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal memperbarui referensi.");
      setTicketNumber("");
      setProofFile(null);
      setNotice({
        type: "success",
        text: "Referensi pengiriman SP4N-LAPOR! resmi tercatat.",
      });
      await refreshBundle();
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Gagal menyimpan referensi.",
      });
    } finally {
      setSavingTicket(false);
    }
  }

  async function handleVerifyRepair(e: React.FormEvent) {
    e.preventDefault();
    if (!repairPhoto) {
      setNotice({
        type: "error",
        text: "Pilih foto jalan terkini untuk dibandingkan dengan bukti dasar.",
      });
      return;
    }
    setNotice(null);
    setVerifyingRepair(true);
    try {
      const fd = new FormData();
      fd.append("image", repairPhoto);
      if (repairNotes.trim()) fd.append("notes", repairNotes.trim());

      const res = await fetch(
        `/api/incidents/${incident.incidentNumber}/verify-repair`,
        {
          method: "POST",
          body: fd,
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Verifikasi perbaikan gagal.");
      setRepairPhoto(null);
      setRepairNotes("");
      setNotice({
        type: "success",
        text: "Perbandingan perbaikan dikirim. Penilaian awal AI tercatat; menunggu audit manusia.",
      });
      await refreshBundle();
    } catch (err) {
      setNotice({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Gagal mengirim verifikasi perbaikan.",
      });
    } finally {
      setVerifyingRepair(false);
    }
  }

  async function handleInspectCheckpoint(
    e: React.FormEvent,
    checkpointId: string
  ) {
    e.preventDefault();
    const file = checkpointFiles[checkpointId];
    if (!file) {
      setNotice({
        type: "error",
        text: "Lampirkan foto jalan terkini untuk memeriksa titik pemantauan ini.",
      });
      return;
    }
    setNotice(null);
    setSubmittingCheckpointId(checkpointId);
    try {
      const fd = new FormData();
      fd.append("image", file);
      if (checkpointNotes[checkpointId]?.trim()) {
        fd.append("notes", checkpointNotes[checkpointId]!.trim());
      }
      const res = await fetch(`/api/monitoring/${checkpointId}/inspect`, {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Pembaruan titik pemantauan gagal.");
      setCheckpointFiles((prev) => ({ ...prev, [checkpointId]: null }));
      setNotice({
        type: "success",
        text: "Bukti titik pemantauan tercatat.",
      });
      await refreshBundle();
    } catch (err) {
      setNotice({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Gagal mengirim pemeriksaan titik pemantauan.",
      });
    } finally {
      setSubmittingCheckpointId(null);
    }
  }

  const latestInitialAi = bundle.aiAssessments.find(
    (a) => a.assessmentKind === "INITIAL_DAMAGE"
  );
  const latestSubmission = bundle.officialSubmissions[0] ?? null;
  const formattedText = String(
    latestSubmission?.complaintPackage?.formattedComplaintText ?? ""
  );

  const tabs: Array<{
    key: WorkspaceTab;
    label: string;
    badge?: number;
    icon: typeof ImageIcon;
  }> = [
    {
      key: "overview",
      label: "Bukti & Validasi",
      badge: bundle.media.length,
      icon: ImageIcon,
    },
    {
      key: "escalation",
      label: "Eskalasi SP4N-LAPOR!",
      badge: bundle.officialSubmissions.length || undefined,
      icon: FileText,
    },
    {
      key: "repair",
      label: "Perbaikan & 30/60/90h",
      badge: bundle.repairVerifications.length || undefined,
      icon: Camera,
    },
    {
      key: "audit",
      label: "Audit & Duplikat",
      badge: bundle.statusHistory.length,
      icon: History,
    },
  ];

  return (
    <div className="flex flex-1 min-h-0 flex-col gap-2.5 overflow-hidden">
      {notice ? (
        <div
          role={notice.type === "error" ? "alert" : "status"}
          className={cn(
            "shrink-0 rounded-xl border px-3.5 py-2 text-xs flex items-center justify-between gap-2",
            notice.type === "error"
              ? "border-red-400/30 bg-red-500/10 text-red-200"
              : "border-emerald-300/30 bg-emerald-400/10 text-emerald-100"
          )}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="font-mono text-[10px] uppercase tracking-wider opacity-75 hover:opacity-100 cursor-pointer"
          >
            Tutup
          </button>
        </div>
      ) : null}

      {/* Compact Incident Header Strip */}
      <Card className="shrink-0 rounded-2xl p-3.5 sm:px-4 sm:py-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-mono text-xs font-bold text-[#ff8a8d]">
                {incident.incidentNumber}
              </span>
              <StatusBadge status={incident.status} className="text-[10px]" />
              <SeverityBadge severity={incident.severity} className="text-[10px]" />
              <CategoryBadge category={incident.damageType} className="text-[10px]" />
              <span className="hidden md:inline-flex items-center gap-1 font-mono text-[11px] text-slate-400 ml-1">
                <MapPin className="h-3 w-3 text-[#ff8a8d]" aria-hidden="true" />
                {formatCoords(incident.latitude, incident.longitude)}
                {incident.municipality ? ` · ${incident.municipality}` : ""}
              </span>
            </div>

            <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
              <h1 className="text-lg sm:text-xl font-semibold tracking-tight text-white truncate">
                {incident.locationDescription ||
                  incident.roadName ||
                  `Insiden ${DAMAGE_CATEGORY_LABELS[incident.damageType]}`}
              </h1>
              <span className="text-[11px] text-slate-400">
                Dilaporkan {formatDateTime(incident.createdAt)}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="hidden xl:flex items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.04] px-3 py-1.5 text-[11px] text-slate-200 max-w-sm truncate">
              <span className="font-mono text-[10px] uppercase text-[#7dd3a7]">
                Berikutnya:
              </span>
              <span className="truncate">
                {getNextRecommendedAction(incident.status)}
              </span>
            </div>
            <a
              href={buildGoogleMapsLink(incident.latitude, incident.longitude)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[34px] items-center gap-1 rounded-full border border-white/15 bg-white/[0.05] px-3 text-xs font-medium text-white hover:bg-white/10"
            >
              Google Maps
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
            <a
              href={buildOpenStreetMapLink(incident.latitude, incident.longitude)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[34px] items-center gap-1 rounded-full border border-white/15 bg-white/[0.05] px-3 text-xs font-medium text-white hover:bg-white/10"
            >
              OSM
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          </div>
        </div>
      </Card>

      {/* Workspace Navigation Tabs */}
      <div
        role="tablist"
        aria-label="Bagian ruang kerja insiden"
        className="shrink-0 flex items-center gap-1.5 overflow-x-auto rounded-2xl border border-white/12 bg-white/[0.03] p-1"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const selected = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              id={`ws-tab-${tab.key}`}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setActiveTab(tab.key)}
              className={cn(
                "relative inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer",
                selected
                  ? "bg-white text-[#07100c] shadow-sm"
                  : "text-slate-300 hover:bg-white/10 hover:text-white"
              )}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tab.label}</span>
              {tab.badge !== undefined ? (
                <span
                  className={cn(
                    "rounded-full px-1.5 py-0.2 font-mono text-[10px] tabular-nums",
                    selected
                      ? "bg-[#07100c]/15 text-[#07100c]"
                      : "bg-white/10 text-slate-300"
                  )}
                >
                  {tab.badge}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {/* Active Workspace Tab Panel */}
      <div
        role="tabpanel"
        aria-labelledby={`ws-tab-${activeTab}`}
        className="flex-1 min-h-0 overflow-hidden"
      >
        {activeTab === "overview" ? (
          <div className="rw-scroll-panel lg:overflow-hidden grid h-full min-h-0 grid-cols-1 lg:grid-cols-12 gap-3">
            {/* Left: Evidence Gallery + Add Evidence */}
            <Card className="lg:col-span-7 min-h-0 flex flex-col rounded-2xl p-4 overflow-hidden">
              <div className="shrink-0 flex items-center justify-between gap-2 pb-2.5 border-b border-white/10">
                <h2 className="text-sm font-semibold text-white">
                  Bukti Foto ({bundle.media.length})
                </h2>
                <span className="font-mono text-[10px] text-slate-400">
                  LOG BUKTI TAK BERUBAH
                </span>
              </div>

              <div className="rw-scroll-panel flex-1 py-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {bundle.media.map((m) => (
                    <figure
                      key={m.id}
                      className="overflow-hidden rounded-xl border border-white/12 bg-white/[0.045]"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={`/api/media/${m.id}`}
                        alt={
                          m.caption ||
                          EVIDENCE_STAGE_LABELS[m.evidenceStage] ||
                          m.evidenceStage
                        }
                        className="aspect-[16/10] w-full object-cover"
                      />
                      <figcaption className="p-2.5 text-xs text-slate-300 space-y-0.5">
                        <div className="flex items-center justify-between font-mono text-[10px] text-slate-400">
                          <span>
                            {EVIDENCE_STAGE_LABELS[m.evidenceStage] ??
                              m.evidenceStage}
                          </span>
                          <span>{formatShortDate(m.uploadedAt)}</span>
                        </div>
                        {m.caption ? (
                          <p className="text-[11px] text-slate-100 line-clamp-1">
                            {m.caption}
                          </p>
                        ) : null}
                      </figcaption>
                    </figure>
                  ))}
                </div>
              </div>

              <form
                onSubmit={handleUploadExtraEvidence}
                className="shrink-0 pt-2.5 border-t border-white/10 flex flex-wrap sm:flex-nowrap items-center gap-2"
              >
                <input
                  id="extra-photo"
                  type="file"
                  aria-label="Foto bukti tambahan"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => setExtraPhoto(e.target.files?.[0] ?? null)}
                  className="max-w-[200px] text-[11px] text-slate-200 file:mr-2 file:rounded-full file:border-0 file:bg-white/10 file:px-3 file:py-1.5 file:text-[11px] file:font-semibold file:text-white"
                />
                <input
                  id="extra-caption"
                  type="text"
                  aria-label="Keterangan bukti"
                  value={extraCaption}
                  onChange={(e) => setExtraCaption(e.target.value)}
                  placeholder="Keterangan opsional..."
                  className="rw-input min-h-[36px] flex-1 px-3 text-xs"
                />
                <Button
                  type="submit"
                  variant="outline"
                  size="sm"
                  className="min-h-[36px] px-3 text-xs shrink-0"
                  disabled={!extraPhoto || uploadingExtra}
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  {uploadingExtra ? "Mengunggah..." : "Tambah Foto"}
                </Button>
              </form>
            </Card>

            {/* Right: AI Assessment + Community Validation */}
            <div className="lg:col-span-5 min-h-0 flex flex-col gap-3 overflow-hidden">
              <Card className="rw-scroll-panel flex-1 rounded-2xl p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-mono text-[10px] uppercase tracking-widest text-slate-400">
                    PENILAIAN VISI AI
                  </p>
                  {latestInitialAi ? (
                    <span className="font-mono text-[10px] text-slate-400">
                      {latestInitialAi.modelIdentifier}
                    </span>
                  ) : null}
                </div>
                {latestInitialAi ? (
                  <div className="mt-1.5 space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-white">
                        {latestInitialAi.processingStatus === "COMPLETED"
                          ? `Dinilai (bukti ${
                              EVIDENCE_QUALITY_LABELS[
                                latestInitialAi.evidenceQuality ?? "FAIR"
                              ] ?? "Cukup"
                            })`
                          : `Menunggu Tinjauan Manual (${AI_PROCESSING_STATUS_LABELS[latestInitialAi.processingStatus] ?? latestInitialAi.processingStatus})`}
                      </span>
                      {latestInitialAi.confidence !== null ? (
                        <span className="font-mono text-[11px] text-[#7dd3a7]">
                          {Math.round(latestInitialAi.confidence * 100)}% keyakinan
                        </span>
                      ) : null}
                    </div>

                    {latestInitialAi.observations.length > 0 ? (
                      <ul className="list-disc pl-4 space-y-0.5 text-slate-200">
                        {latestInitialAi.observations.map((o, i) => (
                          <li key={i}>{o}</li>
                        ))}
                      </ul>
                    ) : null}

                    {latestInitialAi.limitations.length > 0 ? (
                      <ul className="list-disc pl-4 space-y-0.5 text-slate-400">
                        {latestInitialAi.limitations.map((l, i) => (
                          <li key={i}>{l}</li>
                        ))}
                      </ul>
                    ) : null}

                    {latestInitialAi.overrideReason ? (
                      <div className="rounded-lg border border-indigo-300/25 bg-indigo-400/10 p-2 text-[11px] text-indigo-50">
                        <strong>Penimpaan Peninjau:</strong>{" "}
                        {latestInitialAi.overrideReason}
                      </div>
                    ) : null}
                  </div>
                ) : (
                  <p className="mt-2 text-xs text-slate-300">
                    Belum ada penilaian visi otomatis yang tercatat.
                  </p>
                )}
              </Card>

              <Card className="shrink-0 rounded-2xl p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-mono text-[10px] uppercase tracking-widest text-slate-400">
                    VALIDASI KOMUNITAS (TANPA LOGIN)
                  </p>
                </div>

                <div className="mt-2 grid grid-cols-4 gap-1.5 text-[11px]">
                  <div className="rounded-lg bg-white/[0.045] border border-white/10 px-2 py-1.5 text-center">
                    <span className="block text-[10px] text-slate-400">
                      Rusak
                    </span>
                    <strong className="font-mono text-white">
                      {bundle.confirmationCounts.STILL_DAMAGED}
                    </strong>
                  </div>
                  <div className="rounded-lg bg-white/[0.045] border border-white/10 px-2 py-1.5 text-center">
                    <span className="block text-[10px] text-slate-400">
                      Memburuk
                    </span>
                    <strong className="font-mono text-white">
                      {bundle.confirmationCounts.WORSENING}
                    </strong>
                  </div>
                  <div className="rounded-lg bg-white/[0.045] border border-white/10 px-2 py-1.5 text-center">
                    <span className="block text-[10px] text-slate-400">
                      Diperbaiki
                    </span>
                    <strong className="font-mono text-white">
                      {bundle.confirmationCounts.APPEARS_REPAIRED}
                    </strong>
                  </div>
                  <div className="rounded-lg bg-white/[0.045] border border-white/10 px-2 py-1.5 text-center">
                    <span className="block text-[10px] text-slate-400">
                      Tanda
                    </span>
                    <strong className="font-mono text-white">
                      {bundle.confirmationCounts.FLAG_INACCURATE +
                        bundle.confirmationCounts.FLAG_DUPLICATE}
                    </strong>
                  </div>
                </div>

                <form onSubmit={handleCommunitySubmit} className="mt-2.5 space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <select
                      id="confirm-type"
                      aria-label="Observasi komunitas"
                      value={confirmType}
                      onChange={(e) =>
                        setConfirmType(e.target.value as ConfirmationType)
                      }
                      className="rw-select min-h-[36px] px-2.5 text-xs"
                    >
                      {(Object.keys(CONFIRMATION_LABELS) as ConfirmationType[]).map(
                        (k) => (
                          <option key={k} value={k}>
                            {CONFIRMATION_LABELS[k]}
                          </option>
                        )
                      )}
                    </select>
                    <input
                      id="confirm-note"
                      type="text"
                      aria-label="Catatan lapangan"
                      maxLength={500}
                      value={confirmNote}
                      onChange={(e) => setConfirmNote(e.target.value)}
                      placeholder="Catatan lapangan opsional..."
                      className="rw-input min-h-[36px] px-2.5 text-xs"
                    />
                  </div>
                  <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                    <input
                      id="confirm-photo"
                      type="file"
                      aria-label="Foto pendukung konfirmasi"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) =>
                        setConfirmPhoto(e.target.files?.[0] ?? null)
                      }
                      className="flex-1 min-w-0 text-[11px] text-slate-200 file:mr-2 file:rounded-full file:border-0 file:bg-white/10 file:px-2.5 file:py-1 file:text-[11px] file:font-semibold"
                    />
                    <Button
                      type="submit"
                      size="sm"
                      disabled={confirming}
                      className="min-h-[36px] px-3.5 text-xs shrink-0"
                    >
                      <ThumbsUp className="h-3.5 w-3.5" aria-hidden="true" />
                      {confirming ? "Menyimpan..." : "Konfirmasi"}
                    </Button>
                  </div>
                </form>
              </Card>
            </div>
          </div>
        ) : null}

        {activeTab === "escalation" ? (
          <div className="rw-scroll-panel lg:overflow-hidden grid h-full min-h-0 grid-cols-1 lg:grid-cols-12 gap-3">
            {/* Left: Dossier Prep & Preview */}
            <Card className="lg:col-span-7 min-h-0 flex flex-col rounded-2xl p-4 overflow-hidden">
              <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/10">
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-widest text-[#ff8a8d]">
                    ESKALASI PEMERINTAH · SP4N-LAPOR!
                  </p>
                  <h2 className="text-sm sm:text-base font-semibold text-white">
                    Dossier Keluhan Resmi
                  </h2>
                </div>
                <Button
                  type="button"
                  size="sm"
                  className="min-h-[36px] px-3.5 text-xs"
                  onClick={handlePrepareComplaint}
                  disabled={preparingComplaint}
                >
                  <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                  {preparingComplaint
                    ? "Menyiapkan..."
                    : latestSubmission
                      ? "Buat Ulang Dossier"
                      : "Siapkan Paket Keluhan"}
                </Button>
              </div>

              {latestSubmission ? (
                <div className="flex-1 min-h-0 flex flex-col gap-2.5 pt-3 overflow-hidden">
                  <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-mono text-[11px] uppercase text-slate-300">
                      Status:{" "}
                      <strong>
                        {OFFICIAL_SUBMISSION_STATUS_LABELS[
                          latestSubmission.submissionStatus
                        ] ?? latestSubmission.submissionStatus}
                      </strong>
                    </span>
                    {latestSubmission.externalTicketNumber ? (
                      <span className="rounded-full bg-indigo-400/10 border border-indigo-300/25 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-indigo-100">
                        Tiket: {latestSubmission.externalTicketNumber}
                      </span>
                    ) : null}
                  </div>

                  <div className="shrink-0 rounded-xl border border-white/12 bg-white/[0.045] p-3 text-xs space-y-0.5">
                    <p>
                      <strong>Instansi:</strong>{" "}
                      {latestSubmission.recommendedAuthority}
                    </p>
                    <p className="text-slate-400 text-[11px]">
                      {latestSubmission.authorityUncertaintyNote}
                    </p>
                  </div>

                  <pre className="rw-scroll-panel flex-1 rounded-xl border border-white/12 bg-black/40 text-slate-100 p-3 text-xs leading-relaxed whitespace-pre-wrap font-mono">
                    {formattedText}
                  </pre>

                  <div className="shrink-0 flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="min-h-[34px] text-xs"
                      onClick={() => {
                        navigator.clipboard?.writeText(formattedText);
                        setCopiedComplaint(true);
                        setTimeout(() => setCopiedComplaint(false), 2000);
                      }}
                    >
                      {copiedComplaint ? (
                        <>
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          Tersalin
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          Salin Teks
                        </>
                      )}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="min-h-[34px] text-xs"
                      onClick={() => {
                        const blob = new Blob([formattedText], {
                          type: "text/plain;charset=utf-8",
                        });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement("a");
                        a.href = url;
                        a.download = `sp4n-lapor-${incident.incidentNumber}.txt`;
                        a.click();
                        URL.revokeObjectURL(url);
                      }}
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      Unduh
                    </Button>
                    <a
                      href="https://www.lapor.go.id/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full bg-[#ff5a5f] px-4 text-xs font-semibold text-white hover:bg-[#b31220]"
                    >
                      Buka SP4N-LAPOR!
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  </div>
                </div>
              ) : (
                <div className="flex-1 flex items-center justify-center text-center p-6">
                  <p className="max-w-md text-xs sm:text-sm text-slate-300">
                    Klik <strong>Siapkan Paket Keluhan</strong> di atas untuk
                    membuat dossier keluhan SP4N-LAPOR! terstruktur dengan
                    koordinat GPS, penilaian keparahan, dan URL bukti.
                  </p>
                </div>
              )}
            </Card>

            {/* Right: Record Ticket Reference */}
            <Card className="lg:col-span-5 min-h-0 flex flex-col justify-between rounded-2xl p-4 overflow-hidden">
              <div className="space-y-3">
                <div>
                  <h3 className="text-sm sm:text-base font-semibold text-white">
                    Catat Referensi Pengiriman Resmi
                  </h3>
                  <p className="mt-1 text-xs text-slate-300">
                    Eskalasi resmi ditandai selesai setelah ID tiket resmi atau
                    tangkapan layar konfirmasi dicatat.
                  </p>
                </div>

                {latestSubmission ? (
                  canEditAsReporter ? (
                    <form
                      onSubmit={(e) =>
                        handleRecordSubmissionRef(e, latestSubmission.id)
                      }
                      className="space-y-3"
                    >
                      <div>
                        <label
                          htmlFor="ticket-ref"
                          className="block text-xs font-medium text-slate-200 mb-1"
                        >
                          ID Pelacakan / Tiket SP4N-LAPOR!
                        </label>
                        <input
                          id="ticket-ref"
                          type="text"
                          value={ticketNumber}
                          onChange={(e) => setTicketNumber(e.target.value)}
                          placeholder="mis. #LAPOR-2026-88421"
                          className="rw-input w-full px-3 text-xs font-mono"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="submitted-date"
                          className="block text-xs font-medium text-slate-200 mb-1"
                        >
                          Tanggal Pengiriman
                        </label>
                        <input
                          id="submitted-date"
                          type="date"
                          value={submittedDate}
                          onChange={(e) => setSubmittedDate(e.target.value)}
                          className="rw-input w-full px-3 text-xs"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="proof-screenshot"
                          className="block text-xs font-medium text-slate-200 mb-1"
                        >
                          Bukti Tangkapan Layar (opsional jika tiket tersedia)
                        </label>
                        <input
                          id="proof-screenshot"
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          onChange={(e) =>
                            setProofFile(e.target.files?.[0] ?? null)
                          }
                          className="block w-full text-xs text-slate-200 file:mr-3 file:rounded-full file:border-0 file:bg-white/10 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white"
                        />
                      </div>
                      <Button
                        type="submit"
                        disabled={savingTicket}
                        className="w-full"
                      >
                        {savingTicket
                          ? "Menyimpan Referensi..."
                          : "Simpan Tiket & Bukti Resmi"}
                      </Button>
                    </form>
                  ) : (
                    <div className="rounded-xl border border-white/12 glass p-4 text-xs text-slate-200 space-y-2">
                      <div className="flex items-center gap-2 font-semibold text-white">
                        <Lock
                          className="h-4 w-4 text-[#ff8a8d]"
                          aria-hidden="true"
                        />
                        Kode Akses Pelapor Diperlukan
                      </div>
                      <p>
                        Buka laporan Anda di portal Lacak menggunakan ID Insiden
                        dan Kode Akses Privat untuk melampirkan nomor tiket
                        SP4N-LAPOR! resmi.
                      </p>
                      <Link
                        href={`/track?incident=${incident.incidentNumber}`}
                        className="inline-flex items-center gap-1 font-semibold text-[#ff8a8d] underline underline-offset-4"
                      >
                        Buka Laporan di /track
                      </Link>
                    </div>
                  )
                ) : (
                  <div className="rounded-xl border border-dashed border-white/15 bg-white/[0.03] p-4 text-xs text-slate-400">
                    Siapkan paket keluhan resmi terlebih dahulu untuk membuka
                    pencatatan referensi tiket.
                  </div>
                )}

                {latestSubmission?.authorityResponseNote ? (
                  <div className="rounded-xl border border-emerald-300/25 bg-emerald-400/10 p-3 text-xs text-emerald-50">
                    <strong>Respons Instansi Tercatat:</strong>{" "}
                    {latestSubmission.authorityResponseNote}
                  </div>
                ) : null}
              </div>
            </Card>
          </div>
        ) : null}

        {activeTab === "repair" ? (
          <div className="rw-scroll-panel lg:overflow-hidden grid h-full min-h-0 grid-cols-1 lg:grid-cols-12 gap-3">
            {/* Left: After-Repair Verification */}
            <Card className="lg:col-span-6 min-h-0 flex flex-col rounded-2xl p-4 overflow-hidden">
              <div className="shrink-0">
                <p className="font-mono text-[10px] uppercase tracking-widest text-slate-400">
                  VERIFIKASI PERBAIKAN &amp; AUDIT AI
                </p>
                <h2 className="text-sm sm:text-base font-semibold text-white">
                  Audit Perbaikan Sebelum / Sesudah
                </h2>
              </div>

              <form
                onSubmit={handleVerifyRepair}
                className="shrink-0 mt-2.5 pb-3 border-b border-white/10 space-y-2"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    id="repair-after-photo"
                    type="file"
                    aria-label="Foto kondisi jalan terkini"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => setRepairPhoto(e.target.files?.[0] ?? null)}
                    className="block w-full text-[11px] text-slate-200 file:mr-2 file:rounded-full file:border-0 file:bg-white/10 file:px-3 file:py-1.5 file:text-[11px] file:font-semibold file:text-white"
                  />
                  <input
                    id="repair-notes"
                    type="text"
                    aria-label="Catatan observasi perbaikan"
                    value={repairNotes}
                    onChange={(e) => setRepairNotes(e.target.value)}
                    placeholder="Aspal ditambal, tepi ambles..."
                    className="rw-input min-h-[36px] px-3 text-xs"
                  />
                </div>
                <Button
                  type="submit"
                  size="sm"
                  disabled={verifyingRepair || !repairPhoto}
                  className="w-full min-h-[36px] text-xs"
                >
                  <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                  {verifyingRepair
                    ? "Membandingkan Sebelum & Sesudah..."
                    : "Kirim Perbandingan Sesudah Perbaikan"}
                </Button>
              </form>

              <div className="rw-scroll-panel flex-1 pt-3 space-y-3">
                {bundle.repairVerifications.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-6">
                    Belum ada perbandingan foto sesudah perbaikan yang dikirim.
                  </p>
                ) : (
                  bundle.repairVerifications.map((ver) => (
                    <div
                      key={ver.id}
                      className="rounded-xl border border-white/12 bg-white/[0.045] p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-white">
                          Rekomendasi AI
                        </span>
                        <VerificationOutcomeBadge
                          outcome={ver.aiRecommendedOutcome}
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <figure>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={`/api/media/${ver.beforeMediaId}`}
                            alt="Sebelum perbaikan"
                            className="aspect-video w-full rounded-lg object-cover border border-white/12"
                          />
                          <figcaption className="mt-0.5 text-[10px] font-mono text-slate-400">
                            SEBELUM
                          </figcaption>
                        </figure>
                        <figure>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={`/api/media/${ver.afterMediaId}`}
                            alt="Sesudah klaim perbaikan"
                            className="aspect-video w-full rounded-lg object-cover border border-white/12"
                          />
                          <figcaption className="mt-0.5 text-[10px] font-mono text-slate-400">
                            SESUDAH
                          </figcaption>
                        </figure>
                      </div>
                      <div className="text-[11px] text-slate-200 flex flex-wrap items-center justify-between gap-1">
                        <span>
                          Audit Manusia:{" "}
                          <strong>
                            {HUMAN_REVIEW_DECISION_LABELS[ver.humanDecision] ??
                              ver.humanDecision}
                          </strong>
                          {ver.finalOutcome ? ` (${ver.finalOutcome})` : ""}
                        </span>
                        {ver.overrideReason ? (
                          <span className="text-indigo-200">
                            {ver.overrideReason}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </Card>

            {/* Right: 30/60/90 Day Monitoring */}
            <Card className="lg:col-span-6 min-h-0 flex flex-col rounded-2xl p-4 overflow-hidden">
              <div className="shrink-0 pb-2.5 border-b border-white/10">
                <p className="font-mono text-[10px] uppercase tracking-widest text-slate-400">
                  PEMANTAUAN PUBLIK 30 / 60 / 90 HARI
                </p>
                <h2 className="text-sm sm:text-base font-semibold text-white">
                  Titik Pemantauan Ketahanan Pasca Perbaikan
                </h2>
              </div>

              <div className="rw-scroll-panel flex-1 pt-3 space-y-2.5">
                {bundle.repairMonitoring.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-white/20 bg-white/[0.045] p-6 text-center text-xs text-slate-300">
                    Titik pemantauan hari ke-30, 60, dan 90 dijadwalkan secara
                    otomatis setelah peninjau berwenang mengonfirmasi perbaikan
                    sebagai <strong>DIPERBAIKI</strong>.
                  </div>
                ) : (
                  bundle.repairMonitoring.map((cp) => (
                    <div
                      key={cp.id}
                      className="rounded-xl border border-white/12 bg-white/[0.045] p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Clock
                            className="h-3.5 w-3.5 text-slate-400"
                            aria-hidden="true"
                          />
                          <span className="font-semibold text-xs text-white">
                            Titik Pemantauan Hari {cp.checkpointDay}
                          </span>
                          <span className="text-[11px] text-slate-400">
                            Jatuh tempo {formatShortDate(cp.dueAt)}
                          </span>
                        </div>
                        <span className="rounded-full border border-white/20 glass px-2 py-0.5 font-mono text-[10px] font-semibold">
                          {CHECKPOINT_STATUS_LABELS[cp.checkpointStatus] ??
                            cp.checkpointStatus}
                        </span>
                      </div>
                      {cp.notes ? (
                        <p className="text-[11px] text-slate-200">{cp.notes}</p>
                      ) : null}

                      <form
                        onSubmit={(e) => handleInspectCheckpoint(e, cp.id)}
                        className="flex flex-wrap sm:flex-nowrap items-center gap-2 pt-1.5 border-t border-white/10"
                      >
                        <input
                          type="file"
                          aria-label={`Unggah foto pemeriksaan Hari ${cp.checkpointDay}`}
                          accept="image/jpeg,image/png,image/webp"
                          onChange={(e) =>
                            setCheckpointFiles((prev) => ({
                              ...prev,
                              [cp.id]: e.target.files?.[0] ?? null,
                            }))
                          }
                          className="max-w-[180px] text-[11px] text-slate-200 file:mr-2 file:rounded-full file:border-0 file:bg-white/10 file:px-2.5 file:py-1 file:text-[11px] file:font-semibold file:text-white"
                        />
                        <input
                          type="text"
                          aria-label={`Catatan untuk Hari ${cp.checkpointDay}`}
                          placeholder="Catatan pemeriksaan..."
                          value={checkpointNotes[cp.id] ?? ""}
                          onChange={(e) =>
                            setCheckpointNotes((prev) => ({
                              ...prev,
                              [cp.id]: e.target.value,
                            }))
                          }
                          className="rw-input min-h-[34px] flex-1 px-2.5 text-xs"
                        />
                        <Button
                          type="submit"
                          size="sm"
                          className="min-h-[34px] px-3 text-xs shrink-0"
                          disabled={submittingCheckpointId === cp.id}
                        >
                          {submittingCheckpointId === cp.id
                            ? "Memeriksa..."
                            : "Periksa"}
                        </Button>
                      </form>
                    </div>
                  ))
                )}
              </div>
            </Card>
          </div>
        ) : null}

        {activeTab === "audit" ? (
          <div className="rw-scroll-panel lg:overflow-hidden grid h-full min-h-0 grid-cols-1 lg:grid-cols-12 gap-3">
            {/* Left: Immutable Status History */}
            <Card className="lg:col-span-8 min-h-0 flex flex-col rounded-2xl p-4 overflow-hidden">
              <div className="shrink-0 flex items-center justify-between gap-2 pb-2.5 border-b border-white/10">
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-widest text-slate-400">
                    JEJAK AUDIT
                  </p>
                  <h2 className="text-sm sm:text-base font-semibold text-white">
                    Riwayat Status Tak Berubah
                  </h2>
                </div>
                <ShieldCheck
                  className="h-4 w-4 text-slate-500"
                  aria-hidden="true"
                />
              </div>

              <div className="rw-scroll-panel flex-1 pt-3 pl-2">
                <ol className="space-y-3 border-l-2 border-white/12 pl-4">
                  {bundle.statusHistory.map((h) => (
                    <li key={h.id} className="relative">
                      <span
                        aria-hidden="true"
                        className="absolute -left-[22px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-[#060a08]"
                      />
                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        <span className="font-mono text-slate-400">
                          {formatDateTime(h.createdAt)}
                        </span>
                        <span className="rounded-full bg-white/[0.06] px-2 py-0.5 font-semibold text-slate-100">
                          {STATUS_LABELS[h.toStatus]}
                        </span>
                        <span className="font-mono text-[10px] text-slate-400">
                          oleh{" "}
                          {ACTOR_TYPE_LABELS[h.changedByType] ?? h.changedByType}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-200">{h.reason}</p>
                    </li>
                  ))}
                </ol>
              </div>
            </Card>

            {/* Right: Description & Nearby Duplicates */}
            <div className="lg:col-span-4 min-h-0 flex flex-col gap-3 overflow-hidden">
              <Card className="rounded-2xl p-4 space-y-2">
                <p className="font-mono text-[10px] uppercase tracking-widest text-slate-400">
                  DETAIL INSIDEN
                </p>
                <p className="text-xs text-slate-200 leading-relaxed">
                  {incident.description ||
                    "Tidak ada deskripsi naratif tambahan dari pelapor anonim."}
                </p>
                <div className="pt-2 border-t border-white/10 text-[11px] text-slate-400 space-y-1">
                  {incident.roadName ? (
                    <p>
                      <strong className="text-slate-200">Jalan:</strong>{" "}
                      {incident.roadName}
                    </p>
                  ) : null}
                  {incident.municipality ? (
                    <p>
                      <strong className="text-slate-200">Area:</strong>{" "}
                      {incident.municipality}
                    </p>
                  ) : null}
                  <p className="font-mono">
                    {formatCoords(incident.latitude, incident.longitude)}
                  </p>
                </div>
              </Card>

              <Card className="rw-scroll-panel flex-1 rounded-2xl border-amber-300/20 p-4">
                <div className="flex items-center gap-2">
                  <AlertTriangle
                    className="h-4 w-4 text-amber-300 shrink-0"
                    aria-hidden="true"
                  />
                  <h3 className="text-xs font-semibold text-white">
                    Kandidat Duplikat ({bundle.duplicateSuggestions.length})
                  </h3>
                </div>
                {bundle.duplicateSuggestions.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-400">
                    Tidak ada kandidat duplikat terdekat dalam radius spasial.
                  </p>
                ) : (
                  <ul className="mt-2.5 space-y-2 text-xs text-slate-200">
                    {bundle.duplicateSuggestions.map((d) => (
                      <li
                        key={d.id}
                        className="rounded-xl border border-white/10 bg-white/[0.04] p-2.5"
                      >
                        <div className="font-mono font-semibold text-white">
                          {d.candidateIncidentNumber ?? d.candidateIncidentId}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {d.distanceMeters} m jauhnya ·{" "}
                          {Math.round(d.similarityScore * 100)}% cocok ·{" "}
                          <strong>
                            {DUPLICATE_RESOLUTION_LABELS[d.resolutionStatus] ??
                              d.resolutionStatus}
                          </strong>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
