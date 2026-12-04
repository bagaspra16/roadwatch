"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  LocateFixed,
  MapPin,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { HazardMap } from "@/components/hazard-map";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  CategoryBadge,
  SeverityBadge,
  StatusBadge,
} from "@/components/ui/status-badges";
import { DAMAGE_CATEGORY_LABELS } from "@/lib/domain/lifecycle";
import {
  DAMAGE_CATEGORIES,
  type DamageCategory,
  type IncidentRecord,
  type IncidentStatus,
  type SeverityLevel,
} from "@/lib/domain/types";

interface SubmissionReceipt {
  incidentNumber: string;
  incident: IncidentRecord;
  privateAccessToken: string;
  tokenHint: string;
  publicUrl: string;
  autoRejected?: boolean;
  autoDeleteAt?: string | null;
  autoDeleteInSeconds?: number | null;
  rejectionReason?: string | null;
  aiAssessment: {
    id: string;
    processingStatus: string;
    modelIdentifier: string;
    damageDetected: boolean | null;
    damageType: DamageCategory | null;
    severity: SeverityLevel | null;
    confidence: number | null;
    observations: string[];
    limitations: string[];
    needsHumanReview: boolean;
    recommendedAction: string | null;
    errorCode: string | null;
    errorMessage: string | null;
  };
  nearbyDuplicates: Array<{
    incidentNumber: string;
    distanceMeters: number;
    damageType: DamageCategory;
    status: IncidentStatus;
    similarityScore: number;
  }>;
}

/**
 * Compresses large mobile camera photographs client-side (max 1600px) to respect
 * free-tier bandwidth/storage while keeping road surface detail crisp.
 */
async function compressImageIfNeeded(file: File): Promise<File> {
  if (file.size <= 1.2 * 1024 * 1024) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const maxDim = 1600;
    const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
    const width = Math.round(bitmap.width * scale);
    const height = Math.round(bitmap.height * scale);

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.drawImage(bitmap, 0, 0, width, height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.84)
    );
    bitmap.close();
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.\w+$/, ".jpg"), {
      type: "image/jpeg",
    });
  } catch {
    return file;
  }
}

export function ReportForm() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(
    null
  );
  const [manualLat, setManualLat] = useState("");
  const [manualLng, setManualLng] = useState("");
  const [geoStatus, setGeoStatus] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);

  const [locationDescription, setLocationDescription] = useState("");
  const [roadName, setRoadName] = useState("");
  const [municipality, setMunicipality] = useState("");
  const [reporterDamageType, setReporterDamageType] = useState<string>("");
  const [description, setDescription] = useState("");
  const [honeypot, setHoneypot] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<SubmissionReceipt | null>(null);
  const [copiedToken, setCopiedToken] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const [purgedNotice, setPurgedNotice] = useState(false);

  useEffect(() => {
    if (!receipt?.autoRejected || !receipt.autoDeleteAt) return;
    const targetMs = new Date(receipt.autoDeleteAt).getTime();

    const tick = () => {
      const rem = Math.max(0, Math.ceil((targetMs - Date.now()) / 1000));
      setSecondsLeft(rem);
      if (rem === 0) {
        fetch("/api/incidents/purge-expired", { method: "POST" })
          .then(() => setPurgedNotice(true))
          .catch(() => setPurgedNotice(true));
      }
    };

    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [receipt]);

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMessage(null);
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setErrorMessage("Please select a JPEG, PNG, or WebP photograph.");
      return;
    }
    const processed = await compressImageIfNeeded(file);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setImageFile(processed);
    setPreviewUrl(URL.createObjectURL(processed));
  }

  function handleSelectMapCoords(next: { lat: number; lng: number }) {
    setCoords(next);
    setManualLat(next.lat.toFixed(6));
    setManualLng(next.lng.toFixed(6));
    setGeoStatus("Pin placed on map. Drag the red pin to refine if needed.");
  }

  function handleManualCoordBlur() {
    const lat = Number(manualLat);
    const lng = Number(manualLng);
    if (
      Number.isFinite(lat) &&
      Number.isFinite(lng) &&
      lat >= -90 &&
      lat <= 90 &&
      lng >= -180 &&
      lng <= 180
    ) {
      setCoords({ lat, lng });
    }
  }

  function handleDetectGps() {
    if (!navigator.geolocation) {
      setGeoStatus(
        "Geolocation is not supported by this browser. Click on the map or enter coordinates manually."
      );
      return;
    }
    setLocating(true);
    setGeoStatus("Requesting device GPS coordinates...");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const next = {
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        };
        setCoords(next);
        setManualLat(next.lat.toFixed(6));
        setManualLng(next.lng.toFixed(6));
        setGeoStatus(
          `GPS location captured (±${Math.round(pos.coords.accuracy)}m). Adjust the pin on the map if needed.`
        );
        setLocating(false);
      },
      () => {
        setGeoStatus(
          "GPS permission denied or unavailable. No problem—search or click directly on the map to mark the hazard."
        );
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMessage(null);

    if (!imageFile) {
      setErrorMessage("Please take or upload a photograph of the road damage.");
      fileInputRef.current?.focus();
      return;
    }

    const lat = coords?.lat ?? Number(manualLat);
    const lng = coords?.lng ?? Number(manualLng);
    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      (lat === 0 && lng === 0)
    ) {
      setErrorMessage(
        "Please set the hazard location using GPS, clicking the map, or entering valid coordinates."
      );
      return;
    }

    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append("image", imageFile);
      fd.append("latitude", String(lat));
      fd.append("longitude", String(lng));
      if (locationDescription.trim())
        fd.append("locationDescription", locationDescription.trim());
      if (roadName.trim()) fd.append("roadName", roadName.trim());
      if (municipality.trim()) fd.append("municipality", municipality.trim());
      if (reporterDamageType)
        fd.append("reporterDamageType", reporterDamageType);
      if (description.trim()) fd.append("description", description.trim());
      if (honeypot) fd.append("website", honeypot);

      const res = await fetch("/api/incidents", {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed submitting road damage report.");
      }
      setReceipt(data as SubmissionReceipt);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed submitting report."
      );
    } finally {
      setSubmitting(false);
    }
  }

  function handleCopyToken() {
    if (!receipt) return;
    navigator.clipboard?.writeText(receipt.privateAccessToken);
    setCopiedToken(true);
    setTimeout(() => setCopiedToken(false), 2500);
  }

  function handleDownloadReceipt() {
    if (!receipt) return;
    const text = [
      "ROADWATCH ANONYMOUS REPORT RECEIPT",
      "=====================================",
      `Incident ID:         ${receipt.incidentNumber}`,
      `Private Access Code: ${receipt.privateAccessToken}`,
      `Public Incident URL: ${receipt.publicUrl}`,
      `Coordinates:         ${receipt.incident.latitude}, ${receipt.incident.longitude}`,
      `Current Status:      ${receipt.incident.status}`,
      `Submitted At:        ${receipt.incident.createdAt}`,
      "",
      "IMPORTANT: Keep your Private Access Code safe.",
      "ROADWATCH does not store personal accounts or recover lost codes.",
      "Use your Incident ID + Private Access Code at /track to manage",
      "evidence, SP4N-LAPOR! ticket references, and repair verification.",
    ].join("\n");

    const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `roadwatch-receipt-${receipt.incidentNumber}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (receipt?.autoRejected) {
    return (
      <Card
        role="alert"
        className="border-2 border-red-400 bg-red-50 p-6 sm:p-8 space-y-5"
      >
        <div className="flex items-start gap-3">
          <AlertTriangle
            className="h-6 w-6 text-red-700 shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <div>
            <p className="font-mono text-xs font-bold uppercase tracking-widest text-red-700">
              DATA DITOLAK · BUKAN MASALAH JALANAN
            </p>
            <h2 className="mt-1 text-2xl font-semibold text-red-950">
              Submission Rejected — Off-Topic Image ({receipt.incidentNumber})
            </h2>
            <p className="mt-1 text-sm text-red-900">
              {receipt.rejectionReason ||
                "AI Vision detected that this photograph is unrelated to road infrastructure or road damage."}
            </p>
          </div>
        </div>

        {receipt.aiAssessment.observations.length > 0 ? (
          <div className="rounded-2xl border border-red-200 bg-white p-4 text-sm text-red-950">
            <p className="font-semibold">AI Observations</p>
            <ul className="mt-1 list-disc pl-5 space-y-1 text-xs">
              {receipt.aiAssessment.observations.map((obs, idx) => (
                <li key={idx}>{obs}</li>
              ))}
            </ul>
          </div>
        ) : null}

        <div className="rounded-2xl border border-red-300 bg-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2 text-sm font-medium text-red-950">
            <Trash2 className="h-4 w-4 text-red-600" aria-hidden="true" />
            {purgedNotice
              ? "This rejected submission and its uploaded photograph have been permanently deleted."
              : "This submission will be permanently deleted automatically in:"}
          </span>
          <span className="font-mono text-lg font-bold text-red-700 tabular-nums">
            {purgedNotice ? "DELETED" : `${secondsLeft ?? 60}s`}
          </span>
        </div>

        <Button
          type="button"
          variant="default"
          onClick={() => {
            setReceipt(null);
            setImageFile(null);
            setPreviewUrl(null);
            setPurgedNotice(false);
            setSecondsLeft(null);
          }}
        >
          Upload a Valid Road Damage Photo
        </Button>
      </Card>
    );
  }

  if (receipt) {
    return (
      <div className="space-y-6">
        <Card className="border-emerald-300 bg-emerald-50/60 p-6 sm:p-8">
          <div className="flex items-start gap-3">
            <CheckCircle2
              className="h-6 w-6 text-emerald-700 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div>
              <p className="font-mono text-xs uppercase tracking-widest text-emerald-800">
                REPORT PERSISTED
              </p>
              <h2 className="mt-1 text-2xl font-semibold text-[#111214]">
                Incident {receipt.incidentNumber} recorded
              </h2>
              <p className="mt-1 text-sm text-zinc-700">
                Your anonymous report has been saved to the public ROADWATCH
                registry. Save your private access code below before leaving
                this page.
              </p>
            </div>
          </div>

          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-zinc-200 bg-white p-4">
              <p className="font-mono text-[11px] uppercase tracking-widest text-zinc-500">
                INCIDENT ID
              </p>
              <p className="mt-1 font-mono text-xl font-bold text-[#111214]">
                {receipt.incidentNumber}
              </p>
            </div>
            <div className="rounded-2xl border border-red-200 bg-white p-4">
              <p className="font-mono text-[11px] uppercase tracking-widest text-red-700">
                PRIVATE ACCESS CODE (SHOWN ONCE)
              </p>
              <p className="mt-1 font-mono text-lg font-bold break-all text-[#111214]">
                {receipt.privateAccessToken}
              </p>
            </div>
          </div>

          <div
            role="alert"
            className="mt-4 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950"
          >
            <strong>Important:</strong> ROADWATCH stores only a cryptographic
            hash of this code and requires no account. Losing this access code
            may prevent you from accessing private report-management actions.
          </div>

          <div className="mt-5 flex flex-wrap gap-3">
            <Button type="button" onClick={handleCopyToken}>
              {copiedToken ? (
                <>
                  <Check className="h-4 w-4" aria-hidden="true" />
                  Code Copied
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" aria-hidden="true" />
                  Copy Access Code
                </>
              )}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={handleDownloadReceipt}
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Download Receipt (.txt)
            </Button>
            <Link
              href={`/incidents/${receipt.incidentNumber}`}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#e11d2e] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#be1222]"
            >
              View Public Incident &amp; Prepare SP4N-LAPOR!
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </Card>

        {receipt.nearbyDuplicates.length > 0 ? (
          <Card className="border-amber-300 bg-amber-50/70 p-6">
            <div className="flex items-start gap-2.5">
              <AlertTriangle
                className="h-5 w-5 text-amber-700 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div>
                <h3 className="text-base font-semibold text-[#111214]">
                  Possible nearby existing reports detected
                </h3>
                <p className="mt-1 text-sm text-zinc-700">
                  Your report was saved safely and was not deleted. You may also
                  confirm one of these nearby incidents:
                </p>
                <ul className="mt-3 space-y-2">
                  {receipt.nearbyDuplicates.map((dup) => (
                    <li
                      key={dup.incidentNumber}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-white px-4 py-2.5 text-sm"
                    >
                      <div>
                        <span className="font-mono font-semibold">
                          {dup.incidentNumber}
                        </span>{" "}
                        · {DAMAGE_CATEGORY_LABELS[dup.damageType]} ·{" "}
                        {dup.distanceMeters}m away
                      </div>
                      <Link
                        href={`/incidents/${dup.incidentNumber}`}
                        className="text-xs font-semibold text-[#e11d2e] underline underline-offset-4"
                      >
                        Inspect &amp; Confirm
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </Card>
        ) : null}

        <Card className="p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-mono text-xs uppercase tracking-widest text-zinc-500">
                AI VISION TRIAGE STATUS
              </p>
              <h3 className="mt-1 text-lg font-semibold text-[#111214]">
                {receipt.aiAssessment.processingStatus === "COMPLETED"
                  ? "Automated Visual Assessment Complete"
                  : "Saved in Pending Review State"}
              </h3>
            </div>
            <div className="flex flex-wrap gap-2">
              <StatusBadge status={receipt.incident.status} />
              <SeverityBadge severity={receipt.incident.severity} />
              <CategoryBadge category={receipt.incident.damageType} />
            </div>
          </div>

          {receipt.aiAssessment.processingStatus === "COMPLETED" ? (
            <div className="mt-4 space-y-3 text-sm text-zinc-700">
              <p className="text-xs font-mono text-zinc-500">
                Model: {receipt.aiAssessment.modelIdentifier} · Model-reported
                confidence:{" "}
                {receipt.aiAssessment.confidence !== null
                  ? `${Math.round(receipt.aiAssessment.confidence * 100)}%`
                  : "N/A"}
              </p>
              <div>
                <p className="font-semibold text-[#111214]">Observations</p>
                <ul className="mt-1 list-disc pl-5 space-y-1">
                  {receipt.aiAssessment.observations.map((obs, idx) => (
                    <li key={idx}>{obs}</li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="font-semibold text-[#111214]">
                  Limitations &amp; Disclaimers
                </p>
                <ul className="mt-1 list-disc pl-5 space-y-1 text-zinc-600">
                  {receipt.aiAssessment.limitations.map((lim, idx) => (
                    <li key={idx}>{lim}</li>
                  ))}
                </ul>
              </div>
            </div>
          ) : (
            <p className="mt-3 text-sm text-zinc-700">
              {receipt.aiAssessment.errorMessage ||
                "AI analysis was unavailable or unconfigured; your incident and photograph remain safely preserved in the public registry."}
            </p>
          )}
        </Card>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6" noValidate>
      {/* Honeypot against automated spam */}
      <div aria-hidden="true" className="hidden">
        <label htmlFor="website-hp">Leave blank</label>
        <input
          id="website-hp"
          name="website"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={honeypot}
          onChange={(e) => setHoneypot(e.target.value)}
        />
      </div>

      {errorMessage ? (
        <div
          role="alert"
          className="rounded-2xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900"
        >
          <strong>Unable to submit:</strong> {errorMessage}
        </div>
      ) : null}

      {/* Step 1: Photograph */}
      <Card className="p-5 sm:p-7">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="font-mono text-xs uppercase tracking-widest text-[#e11d2e]">
              STEP 01 · REQUIRED
            </p>
            <h2 className="mt-1 text-xl font-semibold text-[#111214]">
              Photograph the road damage
            </h2>
          </div>
          {imageFile ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => fileInputRef.current?.click()}
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Replace Photo
            </Button>
          ) : null}
        </div>

        <p id="photo-hint" className="mt-2 text-sm text-zinc-600">
          Take a clear photo directly from the street or upload an existing
          JPEG, PNG, or WebP image (max 10 MB). Avoid capturing faces or license
          plates when possible.
        </p>

        <input
          ref={fileInputRef}
          id="damage-photo"
          name="image"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          capture="environment"
          aria-describedby="photo-hint"
          onChange={handleFileSelect}
          className="visually-hidden"
        />

        {previewUrl ? (
          <div className="mt-4 overflow-hidden rounded-2xl border border-zinc-200 bg-zinc-100">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewUrl}
              alt="Preview of selected road damage photograph"
              className="max-h-[360px] w-full object-contain bg-zinc-950/5"
            />
            <div className="px-4 py-2.5 bg-white border-t border-zinc-200 text-xs text-zinc-600 flex items-center justify-between">
              <span>{imageFile?.name}</span>
              <span>
                {imageFile
                  ? `${(imageFile.size / 1024).toFixed(0)} KB`
                  : ""}
              </span>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="mt-4 flex w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-zinc-300 bg-zinc-50/70 px-6 py-10 text-center hover:border-[#111214] hover:bg-zinc-100/70 transition-colors cursor-pointer"
          >
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#111214] text-white">
              <Camera className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="text-sm font-semibold text-[#111214]">
              Tap to Take Photo or Choose Image
            </span>
            <span className="text-xs text-zinc-500">
              JPEG, PNG, WebP · Compressed automatically on mobile
            </span>
          </button>
        )}
      </Card>

      {/* Step 2: Geographic Location */}
      <Card className="p-5 sm:p-7">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="font-mono text-xs uppercase tracking-widest text-[#e11d2e]">
              STEP 02 · REQUIRED
            </p>
            <h2 className="mt-1 text-xl font-semibold text-[#111214]">
              Pin the exact hazard location
            </h2>
          </div>

          <Button
            type="button"
            variant="default"
            onClick={handleDetectGps}
            disabled={locating}
          >
            <LocateFixed className="h-4 w-4" aria-hidden="true" />
            {locating ? "Detecting GPS..." : "Use My Device GPS"}
          </Button>
        </div>

        <p className="mt-2 text-sm text-zinc-600">
          GPS permission is optional. You can search a street name, click
          anywhere on the map to drop or drag the marker, or enter coordinates
          directly.
        </p>

        {geoStatus ? (
          <p
            role="status"
            className="mt-3 rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2 text-xs text-zinc-700"
          >
            {geoStatus}
          </p>
        ) : null}

        <div className="mt-4">
          <HazardMap
            mode="picker"
            selectedLocation={coords}
            onSelectLocation={handleSelectMapCoords}
            onOsmCurated={(osm) => {
              if (!roadName && osm.roadName) setRoadName(osm.roadName);
              if (!municipality && osm.municipality)
                setMunicipality(osm.municipality);
              if (!locationDescription && osm.subDistrict) {
                setLocationDescription(
                  [osm.roadName, osm.subDistrict].filter(Boolean).join(" — ")
                );
              }
            }}
            heightClassName="h-[340px]"
          />
        </div>

        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="lat-input"
              className="block text-sm font-medium text-[#111214]"
            >
              Latitude <span aria-hidden="true">*</span>
            </label>
            <span id="lat-hint" className="block text-xs text-zinc-500 mb-1">
              Decimal degrees (-90 to 90), e.g. -6.208800
            </span>
            <input
              id="lat-input"
              name="latitude"
              type="text"
              inputMode="decimal"
              required
              aria-describedby="lat-hint"
              value={manualLat}
              onChange={(e) => setManualLat(e.target.value)}
              onBlur={handleManualCoordBlur}
              placeholder="-6.208800"
              className="rw-input w-full px-3.5 font-mono text-sm"
            />
          </div>

          <div>
            <label
              htmlFor="lng-input"
              className="block text-sm font-medium text-[#111214]"
            >
              Longitude <span aria-hidden="true">*</span>
            </label>
            <span id="lng-hint" className="block text-xs text-zinc-500 mb-1">
              Decimal degrees (-180 to 180), e.g. 106.845600
            </span>
            <input
              id="lng-input"
              name="longitude"
              type="text"
              inputMode="decimal"
              required
              aria-describedby="lng-hint"
              value={manualLng}
              onChange={(e) => setManualLng(e.target.value)}
              onBlur={handleManualCoordBlur}
              placeholder="106.845600"
              className="rw-input w-full px-3.5 font-mono text-sm"
            />
          </div>
        </div>
      </Card>

      {/* Step 3: Optional Context */}
      <Card className="p-5 sm:p-7">
        <p className="font-mono text-xs uppercase tracking-widest text-zinc-500">
          STEP 03 · OPTIONAL CONTEXT
        </p>
        <h2 className="mt-1 text-xl font-semibold text-[#111214]">
          Add street context (optional)
        </h2>

        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="road-name"
              className="block text-sm font-medium text-[#111214] mb-1"
            >
              Road / Street Name
            </label>
            <input
              id="road-name"
              name="roadName"
              type="text"
              maxLength={160}
              value={roadName}
              onChange={(e) => setRoadName(e.target.value)}
              placeholder="e.g., Jl. Sudirman KM 4"
              className="rw-input w-full px-3.5"
            />
          </div>

          <div>
            <label
              htmlFor="municipality"
              className="block text-sm font-medium text-[#111214] mb-1"
            >
              City / Regency / District
            </label>
            <input
              id="municipality"
              name="municipality"
              type="text"
              maxLength={160}
              value={municipality}
              onChange={(e) => setMunicipality(e.target.value)}
              placeholder="e.g., Jakarta Selatan"
              className="rw-input w-full px-3.5"
            />
          </div>
        </div>

        <div className="mt-4">
          <label
            htmlFor="location-desc"
            className="block text-sm font-medium text-[#111214] mb-1"
          >
            Landmark / Lane Details
          </label>
          <input
            id="location-desc"
            name="locationDescription"
            type="text"
            maxLength={300}
            value={locationDescription}
            onChange={(e) => setLocationDescription(e.target.value)}
            placeholder="e.g., Northbound slow lane in front of Bus Stop Halte X"
            className="rw-input w-full px-3.5"
          />
        </div>

        <div className="mt-4">
          <label
            htmlFor="damage-category"
            className="block text-sm font-medium text-[#111214] mb-1"
          >
            Damage Category (optional — AI will also inspect the photo)
          </label>
          <select
            id="damage-category"
            name="reporterDamageType"
            value={reporterDamageType}
            onChange={(e) => setReporterDamageType(e.target.value)}
            className="rw-select w-full px-3.5"
          >
            <option value="">Let AI / Reviewers classify</option>
            {DAMAGE_CATEGORIES.filter((c) => c !== "UNVERIFIABLE").map(
              (cat) => (
                <option key={cat} value={cat}>
                  {DAMAGE_CATEGORY_LABELS[cat]}
                </option>
              )
            )}
          </select>
        </div>

        <div className="mt-4">
          <label
            htmlFor="incident-desc"
            className="block text-sm font-medium text-[#111214] mb-1"
          >
            Hazard Description
          </label>
          <textarea
            id="incident-desc"
            name="description"
            rows={3}
            maxLength={1500}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe hazard size, traffic impact, water pooling, or safety risks for motorcyclists/cyclists..."
            className="rw-textarea w-full p-3.5"
          />
        </div>
      </Card>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-zinc-200 bg-white p-5">
        <p className="text-xs text-zinc-600 max-w-xl leading-relaxed">
          By submitting, you confirm this photograph is published publicly to
          document road infrastructure conditions. No account or personal
          identity is collected.
        </p>
        <Button
          type="submit"
          variant="danger"
          size="lg"
          disabled={submitting}
          className="shrink-0"
        >
          <MapPin className="h-4 w-4" aria-hidden="true" />
          {submitting ? "Submitting & Analyzing..." : "Submit Anonymous Report"}
        </Button>
      </div>
    </form>
  );
}
