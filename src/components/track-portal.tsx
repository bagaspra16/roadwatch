"use client";

import { useState } from "react";
import { KeyRound, Lock, LogOut, ShieldCheck } from "lucide-react";
import { IncidentWorkspace } from "@/components/incident-workspace";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { IncidentDetailBundle } from "@/lib/domain/types";

export function TrackPortal({
  initialUnlockedBundle,
  prefillIncidentNumber = "",
}: {
  initialUnlockedBundle: IncidentDetailBundle | null;
  prefillIncidentNumber?: string;
}) {
  const [bundle, setBundle] = useState<IncidentDetailBundle | null>(
    initialUnlockedBundle
  );
  const [incidentNumber, setIncidentNumber] = useState(prefillIncidentNumber);
  const [accessToken, setAccessToken] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleUnlock(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/reports/access", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          incidentNumber: incidentNumber.trim().toUpperCase(),
          accessToken: accessToken.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "ID Insiden atau kode akses tidak valid.");
      }
      setBundle(data.bundle as IncidentDetailBundle);
      setAccessToken("");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Tidak dapat memverifikasi kode akses privat."
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleLock() {
    await fetch("/api/reports/access", { method: "DELETE" });
    setBundle(null);
  }

  if (bundle) {
    return (
      <div className="flex flex-1 min-h-0 flex-col gap-2.5 overflow-hidden">
        <Card className="shrink-0 rounded-2xl border-emerald-300/30 bg-emerald-400/10 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs sm:text-sm text-emerald-50 min-w-0">
            <KeyRound
              className="h-4 w-4 text-emerald-300 shrink-0"
              aria-hidden="true"
            />
            <span className="truncate">
              Akses pelapor privat terbuka untuk{" "}
              <strong className="font-mono">
                {bundle.incident.incidentNumber}
              </strong>
              {" · "}Bukti, tiket SP4N-LAPOR! &amp; verifikasi perbaikan aktif
            </span>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="min-h-[34px] px-3 text-xs shrink-0"
            onClick={handleLock}
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            Kunci Akses
          </Button>
        </Card>

        <IncidentWorkspace initialBundle={bundle} canEditAsReporter={true} />
      </div>
    );
  }

  return (
    <div className="flex flex-1 min-h-0 items-center justify-center overflow-hidden p-2">
      <Card className="w-full max-w-xl rounded-3xl p-5 sm:p-7">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-widest text-[#ff8a8d]">
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            PEMULIHAN LAPORAN TANPA KATA SANDI
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/[0.05] px-2.5 py-0.5 font-mono text-[10px] text-[#7dd3a7]">
            <ShieldCheck className="h-3 w-3" aria-hidden="true" />
            TANPA LOGIN
          </span>
        </div>

        <h1 className="display-font mt-2 text-2xl sm:text-3xl tracking-tight text-white">
          Lacak &amp; Kelola Laporan Anda
        </h1>
        <p className="mt-1 text-xs sm:text-sm text-slate-300">
          Masukkan ID Insiden dan Kode Akses Privat yang diterbitkan saat Anda
          mengirim laporan.
        </p>

        {error ? (
          <div
            role="alert"
            className="mt-3 rounded-xl border border-red-400/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200"
          >
            {error}
          </div>
        ) : null}

        <form onSubmit={handleUnlock} className="mt-4 space-y-3.5">
          <div>
            <label
              htmlFor="track-incident-id"
              className="block text-xs font-medium text-white"
            >
              ID Insiden <span aria-hidden="true">*</span>
            </label>
            <span
              id="track-id-hint"
              className="block text-[11px] text-slate-400 mb-1"
            >
              Format: RW-YYYY-XXXXXX (mis. RW-2026-AB12CD)
            </span>
            <input
              id="track-incident-id"
              name="incidentNumber"
              type="text"
              required
              autoCorrect="off"
              autoCapitalize="characters"
              spellCheck={false}
              aria-describedby="track-id-hint"
              value={incidentNumber}
              onChange={(e) => setIncidentNumber(e.target.value)}
              placeholder="RW-2026-XXXXXX"
              className="rw-input w-full px-3.5 font-mono text-sm uppercase"
            />
          </div>

          <div>
            <label
              htmlFor="track-access-code"
              className="block text-xs font-medium text-white"
            >
              Kode Akses Privat <span aria-hidden="true">*</span>
            </label>
            <span
              id="track-code-hint"
              className="block text-[11px] text-slate-400 mb-1"
            >
              Format: RWK-XXXX-XXXX-XXXX-XXXX dari bukti laporan Anda
            </span>
            <input
              id="track-access-code"
              name="accessToken"
              type="text"
              required
              autoCorrect="off"
              autoCapitalize="characters"
              spellCheck={false}
              aria-describedby="track-code-hint"
              value={accessToken}
              onChange={(e) => setAccessToken(e.target.value)}
              placeholder="RWK-XXXX-XXXX-XXXX-XXXX"
              className="rw-input w-full px-3.5 font-mono text-sm uppercase"
            />
          </div>

          <Button type="submit" size="lg" disabled={loading} className="w-full">
            {loading ? "Memverifikasi Kode Akses..." : "Buka Tampilan Laporan Privat"}
          </Button>
        </form>
      </Card>
    </div>
  );
}
