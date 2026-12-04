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
  DAMAGE_CATEGORY_LABELS,
  getNextRecommendedAction,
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
import { formatCoords, formatDateTime, formatShortDate } from "@/lib/utils";

const CONFIRMATION_LABELS: Record<ConfirmationType, string> = {
  STILL_DAMAGED: "Confirm Still Damaged",
  WORSENING: "Report Worsening",
  APPEARS_REPAIRED: "Appears Repaired",
  FLAG_INACCURATE: "Flag Inaccurate",
  FLAG_DUPLICATE: "Flag Duplicate",
};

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
  // Format "today" in a fixed time zone so SSR and hydration agree.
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
      if (!res.ok) throw new Error(data.error || "Failed submitting confirmation.");
      setConfirmNote("");
      setConfirmPhoto(null);
      setNotice({
        type: "success",
        text: "Community validation recorded with timestamp.",
      });
      await refreshBundle();
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Failed recording update.",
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
      if (!res.ok) throw new Error(data.error || "Failed uploading photo.");
      setExtraPhoto(null);
      setExtraCaption("");
      setNotice({
        type: "success",
        text: "Additional photographic evidence added to the incident record.",
      });
      await refreshBundle();
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Upload failed.",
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
      if (!res.ok) throw new Error(data.error || "Failed preparing package.");
      setNotice({
        type: "success",
        text: "Structured SP4N-LAPOR! complaint package prepared.",
      });
      await refreshBundle();
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Failed preparing package.",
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
      if (!res.ok) throw new Error(data.error || "Failed updating reference.");
      setTicketNumber("");
      setProofFile(null);
      setNotice({
        type: "success",
        text: "Official SP4N-LAPOR! submission reference recorded.",
      });
      await refreshBundle();
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Failed saving reference.",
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
        text: "Select a current road photograph to compare against baseline evidence.",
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
      if (!res.ok) throw new Error(data.error || "Repair verification failed.");
      setRepairPhoto(null);
      setRepairNotes("");
      setNotice({
        type: "success",
        text: "Repair comparison submitted. AI preliminary assessment recorded; awaiting human audit.",
      });
      await refreshBundle();
    } catch (err) {
      setNotice({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Failed submitting repair verification.",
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
        text: "Attach a current road photograph to inspect this checkpoint.",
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
      if (!res.ok) throw new Error(data.error || "Checkpoint update failed.");
      setCheckpointFiles((prev) => ({ ...prev, [checkpointId]: null }));
      setNotice({
        type: "success",
        text: "Monitoring checkpoint evidence recorded.",
      });
      await refreshBundle();
    } catch (err) {
      setNotice({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Failed submitting checkpoint inspection.",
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

  return (
    <div className="space-y-6">
      {notice ? (
        <div
          role={notice.type === "error" ? "alert" : "status"}
          className={
            notice.type === "error"
              ? "rounded-2xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900"
              : "rounded-2xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
          }
        >
          {notice.text}
        </div>
      ) : null}

      {/* Incident Header Summary */}
      <Card className="p-6 sm:p-8">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-sm font-bold text-[#e11d2e]">
                {incident.incidentNumber}
              </span>
              <StatusBadge status={incident.status} />
              <SeverityBadge severity={incident.severity} />
              <CategoryBadge category={incident.damageType} />
            </div>

            <h1 className="mt-3 text-2xl sm:text-3xl font-semibold tracking-tight text-[#111214]">
              {incident.locationDescription ||
                incident.roadName ||
                `${DAMAGE_CATEGORY_LABELS[incident.damageType]} Incident`}
            </h1>

            <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-zinc-600">
              <span className="inline-flex items-center gap-1.5 font-mono text-xs">
                <MapPin className="h-3.5 w-3.5 text-[#e11d2e]" aria-hidden="true" />
                {formatCoords(incident.latitude, incident.longitude)}
              </span>
              {incident.roadName ? <span>Road: {incident.roadName}</span> : null}
              {incident.municipality ? (
                <span>Area: {incident.municipality}</span>
              ) : null}
              <span>Reported: {formatDateTime(incident.createdAt)}</span>
            </p>

            {incident.description ? (
              <p className="mt-4 text-sm text-zinc-700 leading-relaxed max-w-3xl">
                {incident.description}
              </p>
            ) : null}
          </div>

          <div className="flex flex-wrap gap-2 shrink-0">
            <a
              href={buildGoogleMapsLink(incident.latitude, incident.longitude)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-zinc-300 bg-white px-4 py-2 text-xs font-semibold text-[#111214] hover:bg-zinc-100"
            >
              Open in Google Maps
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
            <a
              href={buildOpenStreetMapLink(
                incident.latitude,
                incident.longitude
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-zinc-300 bg-white px-4 py-2 text-xs font-semibold text-[#111214] hover:bg-zinc-100"
            >
              OpenStreetMap
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>
        </div>

        <div className="mt-6 rounded-2xl border border-zinc-200 bg-zinc-50 px-4 py-3 text-sm text-zinc-700">
          <span className="font-mono text-xs uppercase tracking-wider text-zinc-500 mr-2">
            NEXT RECOMMENDED ACTION:
          </span>
          {getNextRecommendedAction(incident.status)}
        </div>
      </Card>

      {/* Evidence Gallery & AI Assessment */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-7 p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-[#111214]">
              Photographic Evidence ({bundle.media.length})
            </h2>
            <span className="font-mono text-xs text-zinc-500">
              IMMUTABLE EVIDENCE LOG
            </span>
          </div>

          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {bundle.media.map((m) => (
              <figure
                key={m.id}
                className="overflow-hidden rounded-2xl border border-zinc-200 bg-zinc-50"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/api/media/${m.id}`}
                  alt={m.caption || `Evidence stage ${m.evidenceStage}`}
                  className="aspect-[4/3] w-full object-cover"
                />
                <figcaption className="p-3 text-xs text-zinc-600 space-y-1">
                  <div className="flex items-center justify-between font-mono text-[11px] text-zinc-500">
                    <span>{m.evidenceStage}</span>
                    <span>{formatShortDate(m.uploadedAt)}</span>
                  </div>
                  {m.caption ? (
                    <p className="text-zinc-800">{m.caption}</p>
                  ) : null}
                </figcaption>
              </figure>
            ))}
          </div>

          <form
            onSubmit={handleUploadExtraEvidence}
            className="mt-6 pt-5 border-t border-zinc-200 space-y-3"
          >
            <h3 className="text-sm font-semibold text-[#111214]">
              Add Additional Evidence Photograph
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="extra-photo"
                  className="block text-xs text-zinc-600 mb-1"
                >
                  Select JPEG, PNG, or WebP
                </label>
                <input
                  id="extra-photo"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => setExtraPhoto(e.target.files?.[0] ?? null)}
                  className="block w-full text-xs text-zinc-700 file:mr-3 file:rounded-full file:border-0 file:bg-zinc-900 file:px-4 file:py-2 file:text-xs file:font-semibold file:text-white"
                />
              </div>
              <div>
                <label
                  htmlFor="extra-caption"
                  className="block text-xs text-zinc-600 mb-1"
                >
                  Caption (optional)
                </label>
                <input
                  id="extra-caption"
                  type="text"
                  value={extraCaption}
                  onChange={(e) => setExtraCaption(e.target.value)}
                  placeholder="Wider angle showing lane context..."
                  className="rw-input w-full px-3 text-sm"
                />
              </div>
            </div>
            <Button
              type="submit"
              variant="outline"
              disabled={!extraPhoto || uploadingExtra}
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              {uploadingExtra ? "Uploading..." : "Upload Additional Photo"}
            </Button>
          </form>
        </Card>

        {/* AI Assessment & Community Validation */}
        <div className="lg:col-span-5 space-y-6">
          <Card className="p-6">
            <p className="font-mono text-xs uppercase tracking-widest text-zinc-500">
              AI VISION ASSESSMENT
            </p>
            {latestInitialAi ? (
              <div className="mt-2 space-y-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-[#111214]">
                    {latestInitialAi.processingStatus === "COMPLETED"
                      ? `Assessed (${latestInitialAi.evidenceQuality ?? "FAIR"} evidence)`
                      : "Pending Manual Review"}
                  </span>
                  <span className="font-mono text-xs text-zinc-500">
                    {latestInitialAi.modelIdentifier}
                  </span>
                </div>

                {latestInitialAi.confidence !== null ? (
                  <p className="text-xs text-zinc-600">
                    Model-reported confidence:{" "}
                    <strong>
                      {Math.round(latestInitialAi.confidence * 100)}%
                    </strong>{" "}
                    (uncalibrated visual indicator, not engineering proof)
                  </p>
                ) : null}

                {latestInitialAi.observations.length > 0 ? (
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                      Visible Observations
                    </p>
                    <ul className="mt-1 list-disc pl-5 space-y-1 text-zinc-700">
                      {latestInitialAi.observations.map((o, i) => (
                        <li key={i}>{o}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                {latestInitialAi.limitations.length > 0 ? (
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                      Explicit Limitations
                    </p>
                    <ul className="mt-1 list-disc pl-5 space-y-1 text-zinc-600">
                      {latestInitialAi.limitations.map((l, i) => (
                        <li key={i}>{l}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                {latestInitialAi.overrideReason ? (
                  <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-3 text-xs text-indigo-950">
                    <strong>Human Reviewer Override:</strong>{" "}
                    {latestInitialAi.overrideReason}
                  </div>
                ) : null}
              </div>
            ) : (
              <p className="mt-2 text-sm text-zinc-600">
                No automated vision assessment recorded yet.
              </p>
            )}
          </Card>

          <Card className="p-6">
            <p className="font-mono text-xs uppercase tracking-widest text-zinc-500">
              COMMUNITY VALIDATION (NO LOGIN)
            </p>
            <h2 className="mt-1 text-lg font-semibold text-[#111214]">
              Confirm current street condition
            </h2>

            <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-xl bg-zinc-50 border border-zinc-200 p-2.5">
                <span className="text-zinc-500">Still damaged:</span>{" "}
                <strong className="font-mono">
                  {bundle.confirmationCounts.STILL_DAMAGED}
                </strong>
              </div>
              <div className="rounded-xl bg-zinc-50 border border-zinc-200 p-2.5">
                <span className="text-zinc-500">Worsening:</span>{" "}
                <strong className="font-mono">
                  {bundle.confirmationCounts.WORSENING}
                </strong>
              </div>
              <div className="rounded-xl bg-zinc-50 border border-zinc-200 p-2.5">
                <span className="text-zinc-500">Appears repaired:</span>{" "}
                <strong className="font-mono">
                  {bundle.confirmationCounts.APPEARS_REPAIRED}
                </strong>
              </div>
              <div className="rounded-xl bg-zinc-50 border border-zinc-200 p-2.5">
                <span className="text-zinc-500">Flags:</span>{" "}
                <strong className="font-mono">
                  {bundle.confirmationCounts.FLAG_INACCURATE +
                    bundle.confirmationCounts.FLAG_DUPLICATE}
                </strong>
              </div>
            </div>

            <form onSubmit={handleCommunitySubmit} className="mt-4 space-y-3">
              <div>
                <label
                  htmlFor="confirm-type"
                  className="block text-xs font-medium text-zinc-700 mb-1"
                >
                  Observation
                </label>
                <select
                  id="confirm-type"
                  value={confirmType}
                  onChange={(e) =>
                    setConfirmType(e.target.value as ConfirmationType)
                  }
                  className="rw-select w-full px-3 text-sm"
                >
                  {(Object.keys(CONFIRMATION_LABELS) as ConfirmationType[]).map(
                    (k) => (
                      <option key={k} value={k}>
                        {CONFIRMATION_LABELS[k]}
                      </option>
                    )
                  )}
                </select>
              </div>
              <div>
                <label
                  htmlFor="confirm-note"
                  className="block text-xs font-medium text-zinc-700 mb-1"
                >
                  Field note (optional)
                </label>
                <input
                  id="confirm-note"
                  type="text"
                  maxLength={500}
                  value={confirmNote}
                  onChange={(e) => setConfirmNote(e.target.value)}
                  placeholder="Passed this intersection today..."
                  className="rw-input w-full px-3 text-sm"
                />
              </div>
              <div>
                <label
                  htmlFor="confirm-photo"
                  className="block text-xs font-medium text-zinc-700 mb-1"
                >
                  Supporting photo (optional)
                </label>
                <input
                  id="confirm-photo"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => setConfirmPhoto(e.target.files?.[0] ?? null)}
                  className="block w-full text-xs text-zinc-700 file:mr-3 file:rounded-full file:border-0 file:bg-zinc-200 file:px-3 file:py-1.5 file:text-xs file:font-semibold"
                />
              </div>
              <Button type="submit" disabled={confirming} className="w-full">
                <ThumbsUp className="h-4 w-4" aria-hidden="true" />
                {confirming ? "Recording..." : "Submit Community Update"}
              </Button>
            </form>
          </Card>
        </div>
      </div>

      {/* MODULE G: Government Escalation & Assisted SP4N-LAPOR! */}
      <Card className="p-6 sm:p-8">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <p className="font-mono text-xs uppercase tracking-widest text-[#e11d2e]">
              GOVERNMENT ESCALATION · ASSISTED MANUAL WORKFLOW
            </p>
            <h2 className="mt-1 text-xl font-semibold text-[#111214]">
              Official SP4N-LAPOR! Complaint Preparation
            </h2>
            <p className="mt-1 text-sm text-zinc-600 max-w-2xl">
              ROADWATCH prepares a structured complaint dossier for you to
              submit independently on SP4N-LAPOR! and lets you record your
              official ticket number and confirmation screenshot here.
            </p>
          </div>
          <Button
            type="button"
            onClick={handlePrepareComplaint}
            disabled={preparingComplaint}
          >
            <FileText className="h-4 w-4" aria-hidden="true" />
            {preparingComplaint
              ? "Preparing Package..."
              : latestSubmission
                ? "Regenerate Complaint Package"
                : "Prepare Official Complaint Package"}
          </Button>
        </div>

        {latestSubmission ? (
          <div className="mt-6 grid grid-cols-1 lg:grid-cols-2 gap-6 pt-6 border-t border-zinc-200">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-xs font-semibold uppercase tracking-wider text-zinc-500">
                  Submission State: {latestSubmission.submissionStatus}
                </span>
                {latestSubmission.externalTicketNumber ? (
                  <span className="rounded-full bg-indigo-50 border border-indigo-200 px-3 py-1 font-mono text-xs font-semibold text-indigo-900">
                    Ticket: {latestSubmission.externalTicketNumber}
                  </span>
                ) : null}
              </div>

              <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 text-xs space-y-1">
                <p>
                  <strong>Recommended Authority:</strong>{" "}
                  {latestSubmission.recommendedAuthority}
                </p>
                <p className="text-zinc-600">
                  <strong>Jurisdiction Note:</strong>{" "}
                  {latestSubmission.authorityUncertaintyNote}
                </p>
              </div>

              <pre className="max-h-64 overflow-auto rounded-2xl border border-zinc-200 bg-zinc-950 text-zinc-100 p-4 text-xs leading-relaxed whitespace-pre-wrap font-mono">
                {formattedText}
              </pre>

              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    navigator.clipboard?.writeText(formattedText);
                    setCopiedComplaint(true);
                    setTimeout(() => setCopiedComplaint(false), 2000);
                  }}
                >
                  {copiedComplaint ? (
                    <>
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      Copy Complaint Text
                    </>
                  )}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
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
                  Download Dossier
                </Button>
                <a
                  href="https://www.lapor.go.id/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[#e11d2e] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#be1222]"
                >
                  Open SP4N-LAPOR!
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </div>
            </div>

            <div className="rounded-2xl border border-zinc-200 bg-zinc-50/80 p-5 space-y-4">
              <h3 className="text-base font-semibold text-[#111214]">
                Record Official Submission Reference
              </h3>
              <p className="text-xs text-zinc-600">
                Official submission is never marked complete without an official
                ticket number or submission confirmation screenshot.
              </p>

              {canEditAsReporter ? (
                <form
                  onSubmit={(e) =>
                    handleRecordSubmissionRef(e, latestSubmission.id)
                  }
                  className="space-y-3"
                >
                  <div>
                    <label
                      htmlFor="ticket-ref"
                      className="block text-xs font-medium text-zinc-700 mb-1"
                    >
                      SP4N-LAPOR! Tracking / Ticket ID
                    </label>
                    <input
                      id="ticket-ref"
                      type="text"
                      value={ticketNumber}
                      onChange={(e) => setTicketNumber(e.target.value)}
                      placeholder="e.g., #LAPOR-2026-88421"
                      className="rw-input w-full px-3 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="submitted-date"
                      className="block text-xs font-medium text-zinc-700 mb-1"
                    >
                      Submission Date
                    </label>
                    <input
                      id="submitted-date"
                      type="date"
                      value={submittedDate}
                      onChange={(e) => setSubmittedDate(e.target.value)}
                      className="rw-input w-full px-3 text-sm"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="proof-screenshot"
                      className="block text-xs font-medium text-zinc-700 mb-1"
                    >
                      Submission Screenshot Proof (optional if ticket provided)
                    </label>
                    <input
                      id="proof-screenshot"
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) =>
                        setProofFile(e.target.files?.[0] ?? null)
                      }
                      className="block w-full text-xs text-zinc-700 file:mr-3 file:rounded-full file:border-0 file:bg-zinc-900 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white"
                    />
                  </div>
                  <Button
                    type="submit"
                    disabled={savingTicket}
                    className="w-full"
                  >
                    {savingTicket
                      ? "Saving Reference..."
                      : "Save Official Ticket & Evidence"}
                  </Button>
                </form>
              ) : (
                <div className="rounded-xl border border-zinc-200 bg-white p-4 text-xs text-zinc-700 space-y-2">
                  <div className="flex items-center gap-2 font-semibold text-[#111214]">
                    <Lock className="h-4 w-4 text-[#e11d2e]" aria-hidden="true" />
                    Reporter Access Code Required
                  </div>
                  <p>
                    To attach an official SP4N-LAPOR! ticket number or
                    screenshot to this incident, unlock your report on the Track
                    portal using your Incident ID and Private Access Code.
                  </p>
                  <Link
                    href={`/track?incident=${incident.incidentNumber}`}
                    className="inline-flex items-center gap-1 font-semibold text-[#e11d2e] underline underline-offset-4"
                  >
                    Unlock Report at /track
                  </Link>
                </div>
              )}

              {latestSubmission.authorityResponseNote ? (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-950">
                  <strong>Authority Response Recorded:</strong>{" "}
                  {latestSubmission.authorityResponseNote}
                </div>
              ) : null}
            </div>
          </div>
        ) : null}
      </Card>

      {/* MODULE I: Before/After Repair Verification & 30/60/90-Day Monitoring */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-6 p-6">
          <p className="font-mono text-xs uppercase tracking-widest text-zinc-500">
            REPAIR VERIFICATION &amp; AI AUDIT
          </p>
          <h2 className="mt-1 text-lg font-semibold text-[#111214]">
            Submit After-Repair Verification Photo
          </h2>
          <p className="mt-1 text-xs text-zinc-600">
            Upload a current photograph from the same vantage point. Groq Qwen
            Vision compares before and after evidence and recommends an outcome
            for human audit.
          </p>

          <form onSubmit={handleVerifyRepair} className="mt-4 space-y-3">
            <div>
              <label
                htmlFor="repair-after-photo"
                className="block text-xs font-medium text-zinc-700 mb-1"
              >
                Current Road Condition Photo (Required)
              </label>
              <input
                id="repair-after-photo"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => setRepairPhoto(e.target.files?.[0] ?? null)}
                className="block w-full text-xs text-zinc-700 file:mr-3 file:rounded-full file:border-0 file:bg-[#111214] file:px-4 file:py-2 file:text-xs file:font-semibold file:text-white"
              />
            </div>
            <div>
              <label
                htmlFor="repair-notes"
                className="block text-xs font-medium text-zinc-700 mb-1"
              >
                Repair Observation Notes
              </label>
              <input
                id="repair-notes"
                type="text"
                value={repairNotes}
                onChange={(e) => setRepairNotes(e.target.value)}
                placeholder="Asphalt patched yesterday, slight edge depression remains..."
                className="rw-input w-full px-3 text-sm"
              />
            </div>
            <Button
              type="submit"
              variant="default"
              disabled={verifyingRepair || !repairPhoto}
              className="w-full"
            >
              <Camera className="h-4 w-4" aria-hidden="true" />
              {verifyingRepair
                ? "Comparing Before & After..."
                : "Submit Repair Comparison"}
            </Button>
          </form>

          {bundle.repairVerifications.length > 0 ? (
            <div className="mt-6 space-y-4 pt-4 border-t border-zinc-200">
              {bundle.repairVerifications.map((ver) => (
                <div
                  key={ver.id}
                  className="rounded-2xl border border-zinc-200 bg-zinc-50 p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#111214]">
                      AI Recommendation:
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
                        alt="Before repair"
                        className="aspect-video w-full rounded-xl object-cover border border-zinc-200"
                      />
                      <figcaption className="mt-1 text-[11px] font-mono text-zinc-500">
                        BEFORE
                      </figcaption>
                    </figure>
                    <figure>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={`/api/media/${ver.afterMediaId}`}
                        alt="After claimed repair"
                        className="aspect-video w-full rounded-xl object-cover border border-zinc-200"
                      />
                      <figcaption className="mt-1 text-[11px] font-mono text-zinc-500">
                        AFTER
                      </figcaption>
                    </figure>
                  </div>
                  <div className="text-xs text-zinc-700 flex flex-wrap items-center justify-between gap-2">
                    <span>
                      Human Audit: <strong>{ver.humanDecision}</strong>
                      {ver.finalOutcome ? ` (${ver.finalOutcome})` : ""}
                    </span>
                    {ver.overrideReason ? (
                      <span className="text-indigo-800">
                        Reason: {ver.overrideReason}
                      </span>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          ) : null}
        </Card>

        {/* 30/60/90 Day Monitoring */}
        <Card className="lg:col-span-6 p-6">
          <p className="font-mono text-xs uppercase tracking-widest text-zinc-500">
            30 / 60 / 90-DAY PUBLIC MONITORING
          </p>
          <h2 className="mt-1 text-lg font-semibold text-[#111214]">
            Post-Repair Durability Checkpoints
          </h2>
          <p className="mt-1 text-xs text-zinc-600">
            Checkpoints start from the verified repair event. Absence of new
            reports never proves good condition—only a photographic inspection
            verifies each milestone.
          </p>

          {bundle.repairMonitoring.length === 0 ? (
            <div className="mt-5 rounded-2xl border border-dashed border-zinc-300 bg-zinc-50 p-6 text-center text-xs text-zinc-600">
              30, 60, and 90-day monitoring checkpoints are automatically
              scheduled once an authorized reviewer confirms a repair outcome as{" "}
              <strong>REPAIRED</strong>.
            </div>
          ) : (
            <div className="mt-5 space-y-4">
              {bundle.repairMonitoring.map((cp) => (
                <div
                  key={cp.id}
                  className="rounded-2xl border border-zinc-200 bg-zinc-50 p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Clock className="h-4 w-4 text-zinc-500" aria-hidden="true" />
                      <span className="font-semibold text-sm text-[#111214]">
                        Day {cp.checkpointDay} Checkpoint
                      </span>
                    </div>
                    <span className="rounded-full border border-zinc-300 bg-white px-2.5 py-0.5 font-mono text-[11px] font-semibold">
                      {cp.checkpointStatus}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-600">
                    Due: {formatShortDate(cp.dueAt)}
                    {cp.inspectedAt
                      ? ` · Inspected: ${formatShortDate(cp.inspectedAt)}`
                      : ""}
                  </p>
                  {cp.notes ? (
                    <p className="text-xs text-zinc-700">{cp.notes}</p>
                  ) : null}

                  <form
                    onSubmit={(e) => handleInspectCheckpoint(e, cp.id)}
                    className="pt-2 border-t border-zinc-200 flex flex-col sm:flex-row gap-2"
                  >
                    <input
                      type="file"
                      aria-label={`Upload Day ${cp.checkpointDay} inspection photo`}
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) =>
                        setCheckpointFiles((prev) => ({
                          ...prev,
                          [cp.id]: e.target.files?.[0] ?? null,
                        }))
                      }
                      className="text-xs text-zinc-700 file:mr-2 file:rounded-full file:border-0 file:bg-zinc-900 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white"
                    />
                    <input
                      type="text"
                      aria-label={`Notes for Day ${cp.checkpointDay}`}
                      placeholder="Inspection note..."
                      value={checkpointNotes[cp.id] ?? ""}
                      onChange={(e) =>
                        setCheckpointNotes((prev) => ({
                          ...prev,
                          [cp.id]: e.target.value,
                        }))
                      }
                      className="rw-input flex-1 px-3 text-xs min-h-[38px]"
                    />
                    <Button
                      type="submit"
                      size="sm"
                      disabled={submittingCheckpointId === cp.id}
                    >
                      {submittingCheckpointId === cp.id
                        ? "Checking..."
                        : "Inspect"}
                    </Button>
                  </form>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Immutable Status History */}
      <Card className="p-6 sm:p-8">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="font-mono text-xs uppercase tracking-widest text-zinc-500">
              AUDIT TRAIL
            </p>
            <h2 className="mt-1 text-lg font-semibold text-[#111214]">
              Immutable Status History
            </h2>
          </div>
          <ShieldCheck className="h-5 w-5 text-zinc-400" aria-hidden="true" />
        </div>

        <ol className="mt-5 space-y-4 border-l-2 border-zinc-200 pl-5">
          {bundle.statusHistory.map((h) => (
            <li key={h.id} className="relative">
              <span
                aria-hidden="true"
                className="absolute -left-[27px] top-1.5 h-3 w-3 rounded-full border-2 border-white bg-[#111214]"
              />
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-mono text-zinc-500">
                  {formatDateTime(h.createdAt)}
                </span>
                <span className="rounded-full bg-zinc-100 px-2 py-0.5 font-semibold text-zinc-800">
                  {STATUS_LABELS[h.toStatus]}
                </span>
                <span className="font-mono text-[11px] text-zinc-500">
                  by {h.changedByType}
                </span>
              </div>
              <p className="mt-1 text-sm text-zinc-700">{h.reason}</p>
            </li>
          ))}
        </ol>
      </Card>

      {bundle.duplicateSuggestions.length > 0 ? (
        <Card className="border-amber-200 bg-amber-50/70 p-6">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="h-5 w-5 text-amber-700 shrink-0" aria-hidden="true" />
            <div>
              <h2 className="text-sm font-semibold text-[#111214]">
                Nearby Duplicate Candidates Detected
              </h2>
              <ul className="mt-2 space-y-1 text-xs text-zinc-700">
                {bundle.duplicateSuggestions.map((d) => (
                  <li key={d.id}>
                    Candidate {d.candidateIncidentNumber ?? d.candidateIncidentId}{" "}
                    ({d.distanceMeters}m away, similarity{" "}
                    {Math.round(d.similarityScore * 100)}%) — Status:{" "}
                    <strong>{d.resolutionStatus}</strong>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </Card>
      ) : null}
    </div>
  );
}
