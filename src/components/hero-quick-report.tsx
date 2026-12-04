"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  LocateFixed,
  MapPin,
  RefreshCw,
  Search,
  Trash2,
} from "lucide-react";
import type { OsmSearchCandidate } from "@/lib/geo/osm";

async function compressQuickPhoto(file: File): Promise<File> {
  if (file.size <= 1.2 * 1024 * 1024) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const maxDim = 1600;
    const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((r) =>
      canvas.toBlob(r, "image/jpeg", 0.84)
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

export function HeroQuickReport() {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement | null>(null);

  const [photo, setPhoto] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [lat, setLat] = useState("");
  const [lng, setLng] = useState("");
  const [roadName, setRoadName] = useState("");
  const [osmQuery, setOsmQuery] = useState("");
  const [osmMatches, setOsmMatches] = useState<OsmSearchCandidate[]>([]);
  const [searchingOsm, setSearchingOsm] = useState(false);

  const [gpsStatus, setGpsStatus] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [created, setCreated] = useState<{
    incidentNumber: string;
    privateAccessToken: string;
    status: string;
    autoRejected?: boolean;
    autoDeleteAt?: string | null;
    rejectionReason?: string | null;
    observations?: string[];
  } | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const [purgedNotice, setPurgedNotice] = useState(false);

  useEffect(() => {
    if (!created?.autoRejected || !created.autoDeleteAt) return;
    const targetMs = new Date(created.autoDeleteAt).getTime();

    const tick = () => {
      const rem = Math.max(0, Math.ceil((targetMs - Date.now()) / 1000));
      setSecondsLeft(rem);
      if (rem === 0) {
        fetch("/api/incidents/purge-expired", { method: "POST" })
          .then(() => {
            setPurgedNotice(true);
            router.refresh();
          })
          .catch(() => setPurgedNotice(true));
      }
    };

    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [created, router]);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    setError(null);
    if (!["image/jpeg", "image/png", "image/webp"].includes(f.type)) {
      setError("Gunakan foto JPEG, PNG, atau WebP.");
      return;
    }
    const processed = await compressQuickPhoto(f);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPhoto(processed);
    setPreviewUrl(URL.createObjectURL(processed));
  }

  function handleDetectGps() {
    if (!navigator.geolocation) {
      setGpsStatus("GPS peramban tidak tersedia. Cari jalan Anda di OSM di bawah.");
      return;
    }
    setLocating(true);
    setGpsStatus("Mengambil koordinat GPS...");
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const latStr = pos.coords.latitude.toFixed(6);
        const lngStr = pos.coords.longitude.toFixed(6);
        setLat(latStr);
        setLng(lngStr);
        setGpsStatus(`GPS terkunci (±${Math.round(pos.coords.accuracy)}m)`);
        setLocating(false);

        try {
          const osmRes = await fetch(`/api/geo/osm?lat=${latStr}&lng=${lngStr}`);
          if (osmRes.ok) {
            const osmData = await osmRes.json();
            if (osmData?.curated?.roadName && !roadName) {
              setRoadName(osmData.curated.roadName);
              setGpsStatus(
                `GPS terkunci · OSM: ${osmData.curated.roadName}${osmData.curated.municipality ? `, ${osmData.curated.municipality}` : ""}`
              );
            }
          }
        } catch {
          // Non-blocking OSM curation
        }
      },
      () => {
        setGpsStatus(
          "GPS ditolak—cari jalan Anda di OpenStreetMap di bawah atau gunakan Pemilih Peta Lengkap."
        );
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 9000 }
    );
  }

  async function handleOsmQuickSearch() {
    if (osmQuery.trim().length < 2) return;
    setSearchingOsm(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/geo/osm?q=${encodeURIComponent(osmQuery.trim())}`
      );
      const data = (await res.json()) as { results?: OsmSearchCandidate[] };
      const list = data.results ?? [];
      setOsmMatches(list);
      if (list[0]) {
        setLat(list[0].latitude.toFixed(6));
        setLng(list[0].longitude.toFixed(6));
        if (list[0].roadName) setRoadName(list[0].roadName);
        setGpsStatus(`OSM ditandai: ${list[0].roadName || list[0].displayName}`);
      } else {
        setGpsStatus("Jalan tidak ditemukan di OpenStreetMap.");
      }
    } catch {
      setGpsStatus("Pencarian OpenStreetMap gagal. Coba masukkan koordinat.");
    } finally {
      setSearchingOsm(false);
    }
  }

  async function handleQuickSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!photo) {
      setError("Ambil atau unggah foto jalan rusak terlebih dahulu.");
      fileRef.current?.click();
      return;
    }

    const latNum = Number(lat);
    const lngNum = Number(lng);
    if (
      !Number.isFinite(latNum) ||
      !Number.isFinite(lngNum) ||
      (latNum === 0 && lngNum === 0)
    ) {
      setError(
        "Ketuk 'Deteksi GPS' atau cari jalan Anda di OpenStreetMap sebelum mengirim."
      );
      return;
    }

    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append("image", photo);
      fd.append("latitude", String(latNum));
      fd.append("longitude", String(lngNum));
      if (roadName.trim()) fd.append("roadName", roadName.trim());

      const res = await fetch("/api/incidents", {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal mengirim laporan.");

      setCreated({
        incidentNumber: data.incidentNumber,
        privateAccessToken: data.privateAccessToken,
        status: data.incident.status,
        autoRejected: Boolean(data.autoRejected),
        autoDeleteAt: data.autoDeleteAt ?? null,
        rejectionReason: data.rejectionReason ?? null,
        observations: data.aiAssessment?.observations ?? [],
      });
      setPurgedNotice(false);
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal mengirim laporan cepat."
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (created?.autoRejected) {
    return (
      <div
        role="alert"
        className="rounded-2xl border-2 border-red-400 bg-red-500/10 p-5 sm:p-6 text-white shadow-2xl space-y-4"
      >
        <div className="flex items-start gap-2.5">
          <AlertTriangle
            className="h-5 w-5 text-red-300 shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <div>
            <p className="font-mono text-[11px] font-bold uppercase tracking-widest text-red-300">
              DATA DITOLAK · BUKAN MASALAH JALANAN
            </p>
            <h2 className="text-lg font-semibold text-red-100">
              Foto di Luar Konteks Jalan ({created.incidentNumber})
            </h2>
          </div>
        </div>

        <p className="text-xs text-red-200 leading-relaxed">
          {created.rejectionReason ||
            "Visi AI mendeteksi bahwa foto yang diunggah tidak menampilkan infrastruktur jalan atau kerusakan jalan."}
        </p>

        {created.observations && created.observations.length > 0 ? (
          <ul className="list-disc pl-4 text-[11px] text-red-200 space-y-0.5">
            {created.observations.slice(0, 3).map((obs, idx) => (
              <li key={idx}>{obs}</li>
            ))}
          </ul>
        ) : null}

        <div className="rounded-xl border border-red-400/25 glass p-3 text-xs flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-medium text-red-200">
            <Trash2 className="h-4 w-4 text-red-400" aria-hidden="true" />
            {purgedNotice
              ? "Pengiriman & foto dihapus permanen."
              : "Menghapus otomatis kiriman tidak relevan dalam:"}
          </span>
          <span className="font-mono text-sm font-bold text-red-300 tabular-nums">
            {purgedNotice ? "TERHAPUS" : `${secondsLeft ?? 60}d`}
          </span>
        </div>

        <button
          type="button"
          onClick={() => {
            setCreated(null);
            setPhoto(null);
            setPreviewUrl(null);
            setPurgedNotice(false);
            setSecondsLeft(null);
          }}
          className="inline-flex min-h-[44px] w-full items-center justify-center rounded-full bg-white/10 px-5 text-xs font-semibold text-white hover:bg-[#ff5a5f] cursor-pointer"
        >
          Unggah Foto Kerusakan Jalan yang Valid
        </button>
      </div>
    );
  }

  if (created) {
    return (
      <div className="rounded-2xl border border-emerald-400/30 glass p-5 sm:p-6 text-white shadow-2xl space-y-4">
        <div className="flex items-start gap-2.5">
          <CheckCircle2
            className="h-5 w-5 text-emerald-300 shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <div>
            <p className="font-mono text-[11px] uppercase tracking-widest text-emerald-300">
              DITANDAI DI REGISTRI OPENSTREETMAP
            </p>
            <h2 className="text-lg font-semibold">{created.incidentNumber}</h2>
          </div>
        </div>

        <div className="rounded-xl border border-white/12 bg-white/[0.045] p-3 text-xs space-y-1">
          <p className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
            KODE AKSES PRIVAT (SIMPAN SEKARANG)
          </p>
          <p className="font-mono text-sm font-bold break-all">
            {created.privateAccessToken}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(created.privateAccessToken);
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            }}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-white/20 glass px-4 text-xs font-semibold text-white hover:bg-white/10 cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                Tersalin
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                Salin Kode
              </>
            )}
          </button>
          <Link
            href={`/incidents/${created.incidentNumber}`}
            className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-full bg-[#ff5a5f] px-4 text-xs font-semibold text-white hover:bg-[#b31220]"
          >
            Eskalasi &amp; Lacak
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        <button
          type="button"
          onClick={() => {
            setCreated(null);
            setPhoto(null);
            setPreviewUrl(null);
            setRoadName("");
          }}
          className="text-xs font-medium text-slate-400 hover:text-white underline underline-offset-4 cursor-pointer"
        >
          Kirim foto bahaya lainnya
        </button>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-white/15 glass p-5 sm:p-6 text-white shadow-2xl">
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-widest text-[#ff8a8d]">
            <span className="h-2 w-2 rounded-full bg-[#ff5a5f] animate-pulse" />
            UNGGAHAN LAPANGAN INSTAN
          </p>
          <h2 className="mt-0.5 text-lg font-semibold tracking-tight">
            Unggah Foto Jalan &amp; Tandai Lokasi
          </h2>
        </div>
        <span className="rounded-full bg-white/10 px-2.5 py-1 font-mono text-[10px] font-semibold text-white">
          TANPA LOGIN
        </span>
      </div>

      {error ? (
        <p
          role="alert"
          className="mt-3 rounded-xl border border-red-400/25 bg-red-500/10 px-3 py-2 text-xs text-red-200"
        >
          {error}
        </p>
      ) : null}

      <form onSubmit={handleQuickSubmit} className="mt-4 space-y-3" noValidate>
        <input
          ref={fileRef}
          id="hero-photo-input"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          capture="environment"
          onChange={handleFileChange}
          className="visually-hidden"
        />

        {previewUrl ? (
          <div className="relative overflow-hidden rounded-xl border border-white/12 bg-white/[0.06]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewUrl}
              alt="Pratinjau bahaya jalan terpilih"
              className="h-36 w-full object-cover"
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-black/80 px-3 py-1.5 text-[11px] font-medium text-white hover:bg-black cursor-pointer"
            >
              <RefreshCw className="h-3 w-3" aria-hidden="true" />
              Ganti
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="group relative flex w-full flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-white/20 bg-white/[0.045] px-4 py-5 text-center hover:border-[#ff8a8d]/50 hover:bg-red-500/10 transition-colors cursor-pointer"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#ff5a5f] text-white group-hover:scale-105 transition-transform">
              <Camera className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="text-sm font-semibold text-white">
              Ketuk untuk Ambil atau Unggah Foto Jalan
            </span>
            <span className="text-xs text-slate-400">
              Triase kerusakan AI instan + penanda OpenStreetMap
            </span>
          </button>
        )}

        {/* Quick GPS OR OpenStreetMap Street Search */}
        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleDetectGps}
            disabled={locating}
            className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-white/20 bg-white/[0.045] px-3 text-xs font-semibold text-white hover:bg-white/10 cursor-pointer shrink-0"
          >
            <LocateFixed className="h-4 w-4 text-[#ff8a8d]" aria-hidden="true" />
            {locating ? "Mencari lokasi..." : "Deteksi GPS"}
          </button>
          <div className="relative flex-1">
            <input
              type="search"
              aria-label="Cari jalan di OpenStreetMap"
              value={osmQuery}
              onChange={(e) => setOsmQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleOsmQuickSearch();
                }
              }}
              placeholder="Atau cari jalan di OSM..."
              className="rw-input min-h-[42px] w-full pl-3 pr-9 text-xs"
            />
            <button
              type="button"
              onClick={handleOsmQuickSearch}
              disabled={searchingOsm}
              aria-label="Cari jalan di OpenStreetMap"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-300 hover:bg-white/10 cursor-pointer"
            >
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {osmMatches.length > 1 ? (
          <ul className="max-h-28 overflow-auto divide-y divide-white/10 rounded-xl border border-white/12 bg-white/[0.045] text-[11px]">
            {osmMatches.slice(0, 3).map((m, idx) => (
              <li key={idx}>
                <button
                  type="button"
                  onClick={() => {
                    setLat(m.latitude.toFixed(6));
                    setLng(m.longitude.toFixed(6));
                    if (m.roadName) setRoadName(m.roadName);
                    setGpsStatus(`OSM ditandai: ${m.roadName || m.displayName}`);
                    setOsmMatches([]);
                  }}
                  className="w-full px-3 py-1.5 text-left hover:bg-white/[0.08] cursor-pointer line-clamp-1"
                >
                  {m.displayName}
                </button>
              </li>
            ))}
          </ul>
        ) : null}

        <div className="grid grid-cols-2 gap-2">
          <input
            type="text"
            aria-label="Lintang"
            inputMode="decimal"
            value={lat}
            onChange={(e) => setLat(e.target.value)}
            placeholder="Lintang (mis. -6.2088)"
            className="rw-input min-h-[40px] w-full px-3 font-mono text-xs"
          />
          <input
            type="text"
            aria-label="Bujur"
            inputMode="decimal"
            value={lng}
            onChange={(e) => setLng(e.target.value)}
            placeholder="Bujur (mis. 106.8456)"
            className="rw-input min-h-[40px] w-full px-3 font-mono text-xs"
          />
        </div>

        {gpsStatus ? (
          <p role="status" className="text-[11px] font-medium text-emerald-200">
            {gpsStatus}
          </p>
        ) : null}

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-full bg-[#ff5a5f] px-5 text-sm font-semibold text-white hover:bg-[#b31220] disabled:opacity-50 cursor-pointer"
          >
            <MapPin className="h-4 w-4" aria-hidden="true" />
            {submitting ? "Mengunggah & Menilai..." : "Terbitkan Laporan Bahaya"}
          </button>
          <Link
            href="/report"
            className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-white/20 px-4 text-xs font-semibold text-slate-200 hover:bg-white/10"
          >
            Pemilih Peta Lengkap
          </Link>
        </div>
      </form>
    </div>
  );
}
