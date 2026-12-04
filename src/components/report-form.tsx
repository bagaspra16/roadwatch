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
  FileText,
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
import { DAMAGE_CATEGORY_LABELS, STATUS_LABELS } from "@/lib/domain/lifecycle";
import {
  DAMAGE_CATEGORIES,
  type DamageCategory,
  type IncidentRecord,
  type IncidentStatus,
  type SeverityLevel,
} from "@/lib/domain/types";
import { cn } from "@/lib/utils";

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
  const [mobileStep, setMobileStep] = useState<"photo" | "location" | "details">(
    "photo"
  );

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
      setErrorMessage("Silakan pilih foto JPEG, PNG, atau WebP.");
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
    setGeoStatus("Pin ditempatkan di peta. Geser untuk menyempurnakan jika perlu.");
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
      setGeoStatus("Geolokasi tidak tersedia. Klik peta atau masukkan koordinat.");
      return;
    }
    setLocating(true);
    setGeoStatus("Meminta GPS perangkat...");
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
          `GPS terkunci (±${Math.round(pos.coords.accuracy)}m). Sesuaikan pin jika perlu.`
        );
        setLocating(false);
      },
      () => {
        setGeoStatus("GPS ditolak. Klik langsung di peta atau cari di OSM.");
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMessage(null);

    if (!imageFile) {
      setErrorMessage("Silakan ambil atau unggah foto kerusakan jalan.");
      setMobileStep("photo");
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
        "Tentukan lokasi bahaya menggunakan GPS, peta, atau koordinat yang valid."
      );
      setMobileStep("location");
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
        throw new Error(data.error || "Gagal mengirim laporan kerusakan jalan.");
      }
      setReceipt(data as SubmissionReceipt);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Gagal mengirim laporan."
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
      "BUKTI LAPORAN ANONIM MATAJALAN",
      "=====================================",
      `ID Insiden:          ${receipt.incidentNumber}`,
      `Kode Akses Privat:   ${receipt.privateAccessToken}`,
      `URL Insiden Publik:  ${receipt.publicUrl}`,
      `Koordinat:           ${receipt.incident.latitude}, ${receipt.incident.longitude}`,
      `Status Saat Ini:     ${STATUS_LABELS[receipt.incident.status] ?? receipt.incident.status}`,
      `Dikirim Pada:        ${receipt.incident.createdAt}`,
      "",
      "PENTING: Simpan Kode Akses Privat Anda dengan aman.",
      "MataJalan tidak menyimpan akun pribadi atau memulihkan kode yang hilang.",
      "Gunakan ID Insiden + Kode Akses Privat Anda di /track untuk mengelola",
      "bukti, referensi tiket SP4N-LAPOR!, dan verifikasi perbaikan.",
    ].join("\n");

    const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `matajalan-receipt-${receipt.incidentNumber}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (receipt?.autoRejected) {
    return (
      <div className="flex-1 min-h-0 flex items-center justify-center overflow-hidden">
        <Card
          role="alert"
          className="w-full max-w-2xl border-2 border-red-400 bg-red-500/10 p-5 sm:p-6 space-y-4"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle
              className="h-6 w-6 text-red-300 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div>
              <p className="font-mono text-xs font-bold uppercase tracking-widest text-red-300">
                DATA DITOLAK · BUKAN MASALAH JALANAN
              </p>
              <h2 className="mt-1 text-xl font-semibold text-red-100">
                Pengiriman Ditolak — Gambar Tidak Relevan ({receipt.incidentNumber})
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-red-200">
                {receipt.rejectionReason ||
                  "Visi AI mendeteksi bahwa foto ini tidak berkaitan dengan infrastruktur jalan atau kerusakan jalan."}
              </p>
            </div>
          </div>

          {receipt.aiAssessment.observations.length > 0 ? (
            <div className="rounded-xl border border-red-400/25 glass p-3 text-xs text-red-100">
              <p className="font-semibold">Observasi AI</p>
              <ul className="mt-1 list-disc pl-4 space-y-0.5">
                {receipt.aiAssessment.observations.slice(0, 3).map((obs, idx) => (
                  <li key={idx}>{obs}</li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="rounded-xl border border-red-400/30 glass p-3.5 flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-red-100">
              <Trash2 className="h-4 w-4 text-red-400 shrink-0" aria-hidden="true" />
              {purgedNotice
                ? "Pengiriman dan foto yang ditolak dihapus permanen."
                : "Menghapus otomatis kiriman tidak relevan dalam:"}
            </span>
            <span className="font-mono text-base font-bold text-red-300 tabular-nums shrink-0">
              {purgedNotice ? "TERHAPUS" : `${secondsLeft ?? 60}d`}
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
            Unggah Foto Kerusakan Jalan yang Valid
          </Button>
        </Card>
      </div>
    );
  }

  if (receipt) {
    return (
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3 overflow-hidden">
        <Card className="lg:col-span-7 min-h-0 flex flex-col justify-between border-emerald-300/30 bg-emerald-400/10 p-5 rounded-2xl">
          <div className="space-y-4">
            <div className="flex items-start gap-3">
              <CheckCircle2
                className="h-6 w-6 text-emerald-300 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div>
                <p className="font-mono text-[11px] uppercase tracking-widest text-emerald-200">
                  LAPORAN TERSIMPAN DI REGISTRI
                </p>
                <h2 className="mt-0.5 text-xl sm:text-2xl font-semibold text-white">
                  Insiden {receipt.incidentNumber} tercatat
                </h2>
                <p className="mt-1 text-xs sm:text-sm text-slate-200">
                  Simpan kode akses privat Anda di bawah sebelum pergi. Tidak ada
                  akun atau email yang disimpan untuk memulihkannya.
                </p>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-white/12 glass p-3.5">
                <p className="font-mono text-[10px] uppercase tracking-widest text-slate-400">
                  ID INSIDEN
                </p>
                <p className="mt-1 font-mono text-lg font-bold text-white">
                  {receipt.incidentNumber}
                </p>
              </div>
              <div className="rounded-xl border border-red-400/25 glass p-3.5">
                <p className="font-mono text-[10px] uppercase tracking-widest text-red-300">
                  KODE AKSES PRIVAT (DITAMPILKAN SEKALI)
                </p>
                <p className="mt-1 font-mono text-sm sm:text-base font-bold break-all text-white">
                  {receipt.privateAccessToken}
                </p>
              </div>
            </div>

            <div
              role="alert"
              className="rounded-xl border border-amber-300/30 bg-amber-300/10 px-3.5 py-2.5 text-xs text-amber-100"
            >
              <strong>Penting:</strong> MataJalan hanya menyimpan hash
              kriptografis dari kode ini. Gunakan ID Insiden + kode Anda di{" "}
              <code className="font-mono">/track</code> untuk melakukan eskalasi
              atau audit.
            </div>
          </div>

          <div className="pt-4 flex flex-wrap gap-2">
            <Button type="button" size="sm" onClick={handleCopyToken}>
              {copiedToken ? (
                <>
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  Kode Tersalin
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  Salin Kode
                </>
              )}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleDownloadReceipt}
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Bukti (.txt)
            </Button>
            <Link
              href={`/incidents/${receipt.incidentNumber}`}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[#ff5a5f] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#b31220]"
            >
              Lihat Insiden Publik &amp; SP4N-LAPOR!
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </Card>

        <div className="lg:col-span-5 min-h-0 flex flex-col gap-3 overflow-hidden">
          <Card className="rw-scroll-panel flex-1 p-5 rounded-2xl">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-mono text-[11px] uppercase tracking-widest text-slate-400">
                TRIASE VISI AI
              </p>
              <div className="flex flex-wrap gap-1.5">
                <StatusBadge status={receipt.incident.status} className="text-[10px]" />
                <SeverityBadge severity={receipt.incident.severity} className="text-[10px]" />
                <CategoryBadge category={receipt.incident.damageType} className="text-[10px]" />
              </div>
            </div>
            <h3 className="mt-2 text-base font-semibold text-white">
              {receipt.aiAssessment.processingStatus === "COMPLETED"
                ? "Penilaian Visual Otomatis Selesai"
                : "Disimpan dalam Status Menunggu Tinjauan"}
            </h3>

            {receipt.aiAssessment.processingStatus === "COMPLETED" ? (
              <div className="mt-3 space-y-2.5 text-xs text-slate-200">
                <p className="font-mono text-[11px] text-slate-400">
                  Model: {receipt.aiAssessment.modelIdentifier} · Keyakinan:{" "}
                  {receipt.aiAssessment.confidence !== null
                    ? `${Math.round(receipt.aiAssessment.confidence * 100)}%`
                    : "Tidak Tersedia"}
                </p>
                <div>
                  <p className="font-semibold text-white">Observasi</p>
                  <ul className="mt-1 list-disc pl-4 space-y-0.5">
                    {receipt.aiAssessment.observations.map((obs, idx) => (
                      <li key={idx}>{obs}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <p className="font-semibold text-white">Keterbatasan</p>
                  <ul className="mt-1 list-disc pl-4 space-y-0.5 text-slate-300">
                    {receipt.aiAssessment.limitations.map((lim, idx) => (
                      <li key={idx}>{lim}</li>
                    ))}
                  </ul>
                </div>
              </div>
            ) : (
              <p className="mt-2 text-xs text-slate-300">
                {receipt.aiAssessment.errorMessage ||
                  "Analisis AI tidak tersedia; insiden dan foto Anda tersimpan dengan aman."}
              </p>
            )}
          </Card>

          {receipt.nearbyDuplicates.length > 0 ? (
            <Card className="shrink-0 border-amber-300/30 bg-amber-300/10 p-4 rounded-2xl">
              <div className="flex items-start gap-2">
                <AlertTriangle
                  className="h-4 w-4 text-amber-300 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div className="min-w-0 flex-1">
                  <h3 className="text-xs font-semibold text-white">
                    Laporan terdekat yang sudah ada terdeteksi
                  </h3>
                  <ul className="mt-1.5 space-y-1">
                    {receipt.nearbyDuplicates.slice(0, 2).map((dup) => (
                      <li
                        key={dup.incidentNumber}
                        className="flex items-center justify-between gap-2 text-xs"
                      >
                        <span className="font-mono text-slate-200 truncate">
                          {dup.incidentNumber} · {dup.distanceMeters}m
                        </span>
                        <Link
                          href={`/incidents/${dup.incidentNumber}`}
                          className="font-semibold text-[#ff8a8d] underline shrink-0"
                        >
                          Periksa
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </Card>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex flex-1 min-h-0 flex-col gap-2.5 overflow-hidden"
      noValidate
    >
      {/* Honeypot */}
      <div aria-hidden="true" className="hidden">
        <label htmlFor="website-hp">Biarkan kosong</label>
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
          className="shrink-0 rounded-xl border border-red-400/30 bg-red-500/10 px-3.5 py-2 text-xs text-red-200"
        >
          <strong>Tidak dapat mengirim:</strong> {errorMessage}
        </div>
      ) : null}

      {/* Mobile Step Switcher (< lg) */}
      <div className="shrink-0 flex lg:hidden items-center gap-1 rounded-full border border-white/15 bg-white/[0.04] p-1">
        {(
          [
            { key: "photo", label: "01 Foto", icon: Camera },
            { key: "location", label: "02 Lokasi", icon: MapPin },
            { key: "details", label: "03 Konteks", icon: FileText },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = mobileStep === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setMobileStep(tab.key)}
              aria-pressed={active}
              className={cn(
                "flex-1 inline-flex items-center justify-center gap-1.5 rounded-full py-1.5 text-xs font-medium cursor-pointer",
                active ? "bg-white text-[#07100c]" : "text-slate-300"
              )}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Compact 12-Col Split Workspace */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3 overflow-hidden">
        {/* Left Column: Step 1 (Photo) + Step 3 (Context & Submit) */}
        <div
          className={cn(
            "lg:col-span-5 min-h-0 flex-col gap-3 overflow-hidden",
            mobileStep === "location" ? "hidden lg:flex" : "flex"
          )}
        >
          {/* Step 1: Photo */}
          <Card
            className={cn(
              "shrink-0 rounded-2xl p-3.5 sm:p-4",
              mobileStep === "details" ? "hidden lg:block" : "block"
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-widest text-[#ff8a8d]">
                  LANGKAH 01 · FOTO WAJIB
                </p>
                <h2 className="text-sm font-semibold text-white">
                  Bukti Kerusakan Jalan
                </h2>
              </div>
              {imageFile ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="min-h-[32px] px-3 text-[11px]"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <RefreshCw className="h-3 w-3" aria-hidden="true" />
                  Ganti
                </Button>
              ) : null}
            </div>

            <input
              ref={fileInputRef}
              id="damage-photo"
              name="image"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              capture="environment"
              onChange={handleFileSelect}
              className="visually-hidden"
            />

            {previewUrl ? (
              <div className="mt-2.5 overflow-hidden rounded-xl border border-white/12 bg-black/30">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={previewUrl}
                  alt="Pratinjau foto kerusakan jalan terpilih"
                  className="h-28 sm:h-32 w-full object-cover"
                />
                <div className="flex items-center justify-between px-3 py-1.5 text-[11px] text-slate-300 border-t border-white/10">
                  <span className="truncate">{imageFile?.name}</span>
                  <span className="font-mono shrink-0 ml-2">
                    {imageFile ? `${(imageFile.size / 1024).toFixed(0)} KB` : ""}
                  </span>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="mt-2.5 flex w-full items-center justify-center gap-3 rounded-xl border-2 border-dashed border-white/20 bg-white/[0.045] px-4 py-5 text-left hover:border-white/35 hover:bg-white/[0.07] transition-colors cursor-pointer"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/10 text-white">
                  <Camera className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <span className="block text-sm font-semibold text-white">
                    Ambil Foto atau Pilih Gambar
                  </span>
                  <span className="block text-[11px] text-slate-400">
                    JPEG, PNG, WebP · Kompres otomatis · Hindari wajah/pelat
                  </span>
                </div>
              </button>
            )}
          </Card>

          {/* Step 3: Optional Context + Submit */}
          <Card
            className={cn(
              "flex-1 min-h-0 flex-col justify-between rounded-2xl p-3.5 sm:p-4 overflow-hidden",
              mobileStep === "photo" ? "hidden lg:flex" : "flex"
            )}
          >
            <div className="rw-scroll-panel flex-1 space-y-2.5 pr-1">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-widest text-slate-400">
                  LANGKAH 03 · KONTEKS JALAN (OPSIONAL)
                </p>
                <h2 className="text-sm font-semibold text-white">
                  Jelaskan Jalan &amp; Dampak Bahaya
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label
                    htmlFor="road-name"
                    className="block text-[11px] font-medium text-slate-300 mb-1"
                  >
                    Nama Jalan
                  </label>
                  <input
                    id="road-name"
                    name="roadName"
                    type="text"
                    maxLength={160}
                    value={roadName}
                    onChange={(e) => setRoadName(e.target.value)}
                    placeholder="Jl. Sudirman KM 4"
                    className="rw-input w-full px-3 text-xs"
                  />
                </div>

                <div>
                  <label
                    htmlFor="municipality"
                    className="block text-[11px] font-medium text-slate-300 mb-1"
                  >
                    Kota / Kabupaten
                  </label>
                  <input
                    id="municipality"
                    name="municipality"
                    type="text"
                    maxLength={160}
                    value={municipality}
                    onChange={(e) => setMunicipality(e.target.value)}
                    placeholder="Jakarta Selatan"
                    className="rw-input w-full px-3 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label
                    htmlFor="location-desc"
                    className="block text-[11px] font-medium text-slate-300 mb-1"
                  >
                    Patokan / Lajur
                  </label>
                  <input
                    id="location-desc"
                    name="locationDescription"
                    type="text"
                    maxLength={300}
                    value={locationDescription}
                    onChange={(e) => setLocationDescription(e.target.value)}
                    placeholder="Northbound slow lane..."
                    className="rw-input w-full px-3 text-xs"
                  />
                </div>

                <div>
                  <label
                    htmlFor="damage-category"
                    className="block text-[11px] font-medium text-slate-300 mb-1"
                  >
                    Kategori Kerusakan
                  </label>
                  <select
                    id="damage-category"
                    name="reporterDamageType"
                    value={reporterDamageType}
                    onChange={(e) => setReporterDamageType(e.target.value)}
                    className="rw-select w-full px-2.5 text-xs"
                  >
                    <option value="">Biarkan AI / Peninjau mengklasifikasi</option>
                    {DAMAGE_CATEGORIES.filter((c) => c !== "UNVERIFIABLE").map(
                      (cat) => (
                        <option key={cat} value={cat}>
                          {DAMAGE_CATEGORY_LABELS[cat]}
                        </option>
                      )
                    )}
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="incident-desc"
                  className="block text-[11px] font-medium text-slate-300 mb-1"
                >
                  Deskripsi Bahaya
                </label>
                <textarea
                  id="incident-desc"
                  name="description"
                  rows={2}
                  maxLength={1500}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Ukuran bahaya, genangan air, atau risiko keselamatan pengendara..."
                  className="rw-textarea min-h-[60px] w-full p-2.5 text-xs"
                />
              </div>
            </div>

            <div className="shrink-0 mt-3 pt-2.5 border-t border-white/10 flex items-center justify-between gap-3">
              <p className="text-[11px] text-slate-400 leading-snug">
                Catatan infrastruktur publik · Tanpa data identitas.
              </p>
              <Button
                type="submit"
                variant="danger"
                size="sm"
                disabled={submitting}
                className="shrink-0 min-h-[40px] px-4"
              >
                <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                {submitting ? "Mengirim..." : "Kirim Laporan"}
              </Button>
            </div>
          </Card>
        </div>

        {/* Right Column: Step 2 (Map Location Picker + Coordinates) */}
        <Card
          className={cn(
            "lg:col-span-7 min-h-0 flex-col gap-2.5 rounded-2xl p-3.5 sm:p-4 overflow-hidden",
            mobileStep === "location" ? "flex h-full" : "hidden lg:flex"
          )}
        >
          <div className="shrink-0 flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="font-mono text-[10px] uppercase tracking-widest text-[#ff8a8d]">
                LANGKAH 02 · LOKASI WAJIB
              </p>
              <h2 className="text-sm font-semibold text-white truncate">
                Tandai Lokasi Tepat di OpenStreetMap
              </h2>
            </div>

            <div className="flex items-center gap-2">
              {geoStatus ? (
                <span
                  role="status"
                  className="hidden sm:inline-block max-w-[240px] truncate rounded-full border border-white/12 bg-white/[0.05] px-2.5 py-1 text-[11px] text-emerald-200"
                >
                  {geoStatus}
                </span>
              ) : null}
              <Button
                type="button"
                variant="default"
                size="sm"
                className="min-h-[36px] px-3 text-xs"
                onClick={handleDetectGps}
                disabled={locating}
              >
                <LocateFixed className="h-3.5 w-3.5 text-[#ff8a8d]" aria-hidden="true" />
                {locating ? "Mencari lokasi..." : "Gunakan GPS Perangkat"}
              </Button>
            </div>
          </div>

          <div className="flex-1 min-h-0">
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
              fillHeight
            />
          </div>

          <div className="shrink-0 grid grid-cols-2 gap-2.5">
            <div>
              <label
                htmlFor="lat-input"
                className="block text-[11px] font-medium text-slate-300 mb-1"
              >
                Lintang <span aria-hidden="true">*</span>
              </label>
              <input
                id="lat-input"
                name="latitude"
                type="text"
                inputMode="decimal"
                required
                value={manualLat}
                onChange={(e) => setManualLat(e.target.value)}
                onBlur={handleManualCoordBlur}
                placeholder="-6.208800"
                className="rw-input min-h-[36px] w-full px-3 font-mono text-xs"
              />
            </div>

            <div>
              <label
                htmlFor="lng-input"
                className="block text-[11px] font-medium text-slate-300 mb-1"
              >
                Bujur <span aria-hidden="true">*</span>
              </label>
              <input
                id="lng-input"
                name="longitude"
                type="text"
                inputMode="decimal"
                required
                value={manualLng}
                onChange={(e) => setManualLng(e.target.value)}
                onBlur={handleManualCoordBlur}
                placeholder="106.845600"
                className="rw-input min-h-[36px] w-full px-3 font-mono text-xs"
              />
            </div>
          </div>
        </Card>
      </div>
    </form>
  );
}
