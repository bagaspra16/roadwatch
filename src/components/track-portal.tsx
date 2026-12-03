"use client";

import { useState } from "react";
import { KeyRound, Lock, LogOut } from "lucide-react";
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
        throw new Error(data.error || "Invalid Incident ID or access code.");
      }
      setBundle(data.bundle as IncidentDetailBundle);
      setAccessToken("");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to verify private access code."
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
      <div className="space-y-6">
        <Card className="p-4 sm:p-5 border-emerald-300 bg-emerald-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm text-emerald-950">
            <KeyRound className="h-5 w-5 text-emerald-700 shrink-0" aria-hidden="true" />
            <span>
              Private reporter access unlocked for{" "}
              <strong className="font-mono">
                {bundle.incident.incidentNumber}
              </strong>
              . You can upload additional evidence, record SP4N-LAPOR! ticket
              references, and submit repair verification photos.
            </span>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={handleLock}>
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            Lock Access
          </Button>
        </Card>

        <IncidentWorkspace initialBundle={bundle} canEditAsReporter={true} />
      </div>
    );
  }

  return (
    <Card className="mx-auto max-w-xl p-6 sm:p-8">
      <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-[#e11d2e]">
        <Lock className="h-4 w-4" aria-hidden="true" />
        PASSWORDLESS REPORT RECOVERY
      </div>
      <h1 className="mt-2 text-2xl sm:text-3xl font-semibold tracking-tight text-[#111214]">
        Track &amp; Manage Your Report
      </h1>
      <p className="mt-2 text-sm text-zinc-600">
        Enter the Incident ID and Private Access Code issued when you submitted
        your report. No account or email is required.
      </p>

      {error ? (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900"
        >
          {error}
        </div>
      ) : null}

      <form onSubmit={handleUnlock} className="mt-6 space-y-4">
        <div>
          <label
            htmlFor="track-incident-id"
            className="block text-sm font-medium text-[#111214]"
          >
            Incident ID <span aria-hidden="true">*</span>
          </label>
          <span id="track-id-hint" className="block text-xs text-zinc-500 mb-1">
            Format: RW-YYYY-XXXXXX (e.g., RW-2026-AB12CD)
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
            className="block text-sm font-medium text-[#111214]"
          >
            Private Access Code <span aria-hidden="true">*</span>
          </label>
          <span
            id="track-code-hint"
            className="block text-xs text-zinc-500 mb-1"
          >
            Format: RWK-XXXX-XXXX-XXXX-XXXX from your report receipt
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
          {loading ? "Verifying Access Code..." : "Unlock Private Report View"}
        </Button>
      </form>
    </Card>
  );
}
