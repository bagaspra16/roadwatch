"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  ExternalLink,
  LogOut,
  RefreshCw,
  Shield,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  SeverityBadge,
  StatusBadge,
  VerificationOutcomeBadge,
} from "@/components/ui/status-badges";
import {
  ALLOWED_STATUS_TRANSITIONS,
  DAMAGE_CATEGORY_LABELS,
  SEVERITY_LABELS,
  STATUS_LABELS,
  VERIFICATION_OUTCOME_LABELS,
} from "@/lib/domain/lifecycle";
import {
  DAMAGE_CATEGORIES,
  INCIDENT_STATUSES,
  INCIDENT_VISIBILITIES,
  SEVERITY_LEVELS,
  VERIFICATION_OUTCOMES,
  type AuditLogRecord,
  type DamageCategory,
  type IncidentDetailBundle,
  type IncidentStatus,
  type IncidentVisibility,
  type PublicIncidentSummary,
  type PublicPlatformStats,
  type SeverityLevel,
  type VerificationOutcome,
} from "@/lib/domain/types";
import { formatDateTime, formatShortDate } from "@/lib/utils";

export function AdminDashboard({
  adminEmail,
  initialStats,
  initialIncidents,
  initialAuditLogs,
}: {
  adminEmail: string;
  initialStats: PublicPlatformStats;
  initialIncidents: PublicIncidentSummary[];
  initialAuditLogs: AuditLogRecord[];
}) {
  const router = useRouter();
  const [incidents, setIncidents] =
    useState<PublicIncidentSummary[]>(initialIncidents);
  const [auditLogs, setAuditLogs] =
    useState<AuditLogRecord[]>(initialAuditLogs);
  const [statusFilter, setStatusFilter] = useState("");
  const [severityFilter, setSeverityFilter] = useState("");
  const [searchFilter, setSearchFilter] = useState("");
  const [loadingList, setLoadingList] = useState(false);

  const [selectedId, setSelectedId] = useState<string | null>(
    initialIncidents[0]?.id ?? null
  );
  const [selectedBundle, setSelectedBundle] =
    useState<IncidentDetailBundle | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Moderation form state
  const [modStatus, setModStatus] = useState<IncidentStatus>("PUBLISHED");
  const [modCategory, setModCategory] = useState<DamageCategory>("POTHOLE");
  const [modSeverity, setModSeverity] = useState<SeverityLevel>("MEDIUM");
  const [modVisibility, setModVisibility] =
    useState<IncidentVisibility>("PUBLIC");
  const [modReason, setModReason] = useState("");
  const [overrideAi, setOverrideAi] = useState(false);
  const [savingMod, setSavingMod] = useState(false);

  // Authority response state
  const [authResponseNote, setAuthResponseNote] = useState("");
  const [authNextStatus, setAuthNextStatus] = useState<
    "UNDER_REVIEW" | "IN_PROGRESS" | "REPAIR_CLAIMED"
  >("UNDER_REVIEW");

  // Verification audit state
  const [verDecision, setVerDecision] = useState<
    "ACCEPTED" | "OVERRIDDEN" | "MORE_PHOTOS_REQUESTED" | "REJECTED"
  >("ACCEPTED");
  const [verFinalOutcome, setVerFinalOutcome] =
    useState<VerificationOutcome>("REPAIRED");
  const [verReason, setVerReason] = useState("");

  const [notice, setNotice] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const loadIncidents = useCallback(async () => {
    setLoadingList(true);
    try {
      const sp = new URLSearchParams();
      if (statusFilter) sp.set("status", statusFilter);
      if (severityFilter) sp.set("severity", severityFilter);
      if (searchFilter.trim()) sp.set("search", searchFilter.trim());
      sp.set("limit", "60");

      const [incRes, logRes] = await Promise.all([
        fetch(`/api/admin/incidents?${sp.toString()}`),
        fetch("/api/admin/audit-logs?limit=40"),
      ]);
      if (incRes.ok) {
        const d = await incRes.json();
        setIncidents(d.items ?? []);
      }
      if (logRes.ok) {
        const l = await logRes.json();
        setAuditLogs(l.logs ?? []);
      }
    } finally {
      setLoadingList(false);
    }
  }, [searchFilter, severityFilter, statusFilter]);

  const loadDetail = useCallback(async (incidentId: string) => {
    setLoadingDetail(true);
    try {
      const res = await fetch(`/api/admin/incidents/${incidentId}`);
      if (!res.ok) return;
      const b = (await res.json()) as IncidentDetailBundle;
      setSelectedBundle(b);
      setModStatus(b.incident.status);
      setModCategory(b.incident.damageType);
      setModSeverity(b.incident.severity);
      setModVisibility(b.incident.visibility);
      setModReason("");
      setOverrideAi(false);
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  useEffect(() => {
    if (selectedId) {
      loadDetail(selectedId);
    }
  }, [selectedId, loadDetail]);

  async function handleSaveModeration(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedBundle) return;
    setNotice(null);
    setSavingMod(true);
    try {
      const latestAi = selectedBundle.aiAssessments[0];
      const res = await fetch(
        `/api/admin/incidents/${selectedBundle.incident.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            status: modStatus,
            damageType: modCategory,
            severity: modSeverity,
            visibility: modVisibility,
            reason: modReason.trim(),
            overrideAssessmentId:
              overrideAi && latestAi ? latestAi.id : undefined,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Moderation failed.");
      setNotice({
        type: "success",
        text: `Updated ${selectedBundle.incident.incidentNumber} and recorded audit log.`,
      });
      await Promise.all([loadIncidents(), loadDetail(selectedBundle.incident.id)]);
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Failed moderating incident.",
      });
    } finally {
      setSavingMod(false);
    }
  }

  async function handleReviewVerification(verificationId: string) {
    if (!selectedBundle) return;
    setNotice(null);
    try {
      const res = await fetch(
        `/api/admin/verifications/${verificationId}/review`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            humanDecision: verDecision,
            finalOutcome: verFinalOutcome,
            overrideReason: verReason.trim() || null,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Verification review failed.");
      setVerReason("");
      setNotice({
        type: "success",
        text:
          data.checkpointsCreated?.length > 0
            ? "Repair verified. 30/60/90-day monitoring checkpoints created."
            : "Repair verification review saved.",
      });
      await Promise.all([loadIncidents(), loadDetail(selectedBundle.incident.id)]);
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Failed reviewing repair.",
      });
    }
  }

  async function handleResolveDuplicate(
    suggestionId: string,
    resolutionStatus: "CONFIRMED_DUPLICATE" | "DISMISSED"
  ) {
    if (!selectedBundle) return;
    setNotice(null);
    const res = await fetch(
      `/api/admin/duplicates/${suggestionId}/resolve`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resolutionStatus }),
      }
    );
    const data = await res.json();
    if (!res.ok) {
      setNotice({
        type: "error",
        text: data.error || "Failed resolving duplicate.",
      });
      return;
    }
    setNotice({
      type: "success",
      text: `Duplicate suggestion marked ${resolutionStatus}.`,
    });
    await Promise.all([loadIncidents(), loadDetail(selectedBundle.incident.id)]);
  }

  async function handleRecordAuthority(submissionId: string) {
    if (!selectedBundle) return;
    setNotice(null);
    const res = await fetch(
      `/api/admin/official-submissions/${submissionId}/respond`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          authorityResponseNote: authResponseNote.trim(),
          nextIncidentStatus: authNextStatus,
        }),
      }
    );
    const data = await res.json();
    if (!res.ok) {
      setNotice({
        type: "error",
        text: data.error || "Failed recording authority response.",
      });
      return;
    }
    setAuthResponseNote("");
    setNotice({
      type: "success",
      text: "Authority response recorded in submission & incident timeline.",
    });
    await Promise.all([loadIncidents(), loadDetail(selectedBundle.incident.id)]);
  }

  async function handleLogout() {
    await fetch("/api/admin/auth", { method: "DELETE" });
    router.push("/admin/login");
    router.refresh();
  }

  const allowedNextStatuses = selectedBundle
    ? Array.from(
        new Set([
          selectedBundle.incident.status,
          ...(ALLOWED_STATUS_TRANSITIONS[selectedBundle.incident.status] ?? []),
        ])
      )
    : INCIDENT_STATUSES;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-[#e11d2e]">
            PROTECTED WORKSPACE · {adminEmail}
          </p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight text-[#111214]">
            ROADWATCH Moderation &amp; Audit Console
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={loadIncidents}
            disabled={loadingList}
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh
          </Button>
          <Button type="button" variant="default" size="sm" onClick={handleLogout}>
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            Sign Out
          </Button>
        </div>
      </div>

      {/* Operational KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-4">
          <p className="font-mono text-[11px] uppercase tracking-widest text-zinc-500">
            PUBLISHED
          </p>
          <p className="mt-1 text-3xl font-semibold tabular-nums">
            {initialStats.totalPublished}
          </p>
        </Card>
        <Card className="p-4">
          <p className="font-mono text-[11px] uppercase tracking-widest text-zinc-500">
            ACTIVE HAZARDS
          </p>
          <p className="mt-1 text-3xl font-semibold tabular-nums text-[#e11d2e]">
            {initialStats.activeHazards}
          </p>
        </Card>
        <Card className="p-4">
          <p className="font-mono text-[11px] uppercase tracking-widest text-zinc-500">
            ESCALATED
          </p>
          <p className="mt-1 text-3xl font-semibold tabular-nums">
            {initialStats.escalatedToAuthority}
          </p>
        </Card>
        <Card className="p-4">
          <p className="font-mono text-[11px] uppercase tracking-widest text-zinc-500">
            REPAIRS VERIFIED
          </p>
          <p className="mt-1 text-3xl font-semibold tabular-nums text-emerald-700">
            {initialStats.repairsVerified}
          </p>
        </Card>
      </div>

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

      {/* Filter Bar */}
      <Card className="p-4">
        <search>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              loadIncidents();
            }}
            className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
          >
            <div>
              <label
                htmlFor="adm-search"
                className="block text-xs font-mono uppercase text-zinc-500 mb-1"
              >
                Search ID / Road
              </label>
              <input
                id="adm-search"
                type="search"
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
                placeholder="RW-2026..."
                className="rw-input w-full px-3 text-sm"
              />
            </div>
            <div>
              <label
                htmlFor="adm-status"
                className="block text-xs font-mono uppercase text-zinc-500 mb-1"
              >
                Status
              </label>
              <select
                id="adm-status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rw-select w-full px-3 text-sm"
              >
                <option value="">All statuses</option>
                {INCIDENT_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {STATUS_LABELS[st]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="adm-sev"
                className="block text-xs font-mono uppercase text-zinc-500 mb-1"
              >
                Severity
              </label>
              <select
                id="adm-sev"
                value={severityFilter}
                onChange={(e) => setSeverityFilter(e.target.value)}
                className="rw-select w-full px-3 text-sm"
              >
                <option value="">All severities</option>
                {SEVERITY_LEVELS.map((sev) => (
                  <option key={sev} value={sev}>
                    {SEVERITY_LABELS[sev]}
                  </option>
                ))}
              </select>
            </div>
            <Button type="submit">Apply Filters</Button>
          </form>
        </search>
      </Card>

      {/* Queue + Inspector Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <Card className="lg:col-span-5 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <caption className="sr-only">
                ROADWATCH incident moderation queue
              </caption>
              <thead className="border-b border-zinc-200 bg-zinc-50 text-zinc-500 font-mono uppercase">
                <tr>
                  <th scope="col" className="px-4 py-3">
                    Incident
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Severity
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {incidents.length === 0 ? (
                  <tr>
                    <td
                      colSpan={3}
                      className="px-4 py-8 text-center text-zinc-500"
                    >
                      No incidents found.
                    </td>
                  </tr>
                ) : (
                  incidents.map((inc) => {
                    const active = selectedId === inc.id;
                    return (
                      <tr
                        key={inc.id}
                        className={
                          active ? "bg-zinc-100" : "hover:bg-zinc-50"
                        }
                      >
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() => setSelectedId(inc.id)}
                            className="text-left font-mono font-semibold text-[#111214] hover:text-[#e11d2e] cursor-pointer"
                          >
                            {inc.incidentNumber}
                          </button>
                          <div className="text-[11px] text-zinc-500 truncate max-w-[160px]">
                            {inc.roadName ||
                              inc.locationDescription ||
                              formatShortDate(inc.createdAt)}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <SeverityBadge severity={inc.severity} />
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge status={inc.status} />
                          {inc.visibility !== "PUBLIC" ? (
                            <span className="ml-1 font-mono text-[10px] text-red-700">
                              [{inc.visibility}]
                            </span>
                          ) : null}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </Card>

        {/* Selected Incident Moderator Inspector */}
        <div className="lg:col-span-7 space-y-6">
          {loadingDetail || !selectedBundle ? (
            <Card className="p-8 text-center text-sm text-zinc-500">
              {loadingDetail
                ? "Loading incident audit record..."
                : "Select an incident from the table to inspect and moderate."}
            </Card>
          ) : (
            <>
              <Card className="p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-mono text-sm font-bold text-[#e11d2e]">
                      {selectedBundle.incident.incidentNumber}
                    </span>
                    <h2 className="text-xl font-semibold text-[#111214]">
                      Metadata, Status &amp; AI Override
                    </h2>
                  </div>
                  <Link
                    href={`/incidents/${selectedBundle.incident.incidentNumber}`}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-zinc-700 hover:text-[#111214] underline underline-offset-4"
                  >
                    Public Page
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>

                {selectedBundle.media[0] ? (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {selectedBundle.media.slice(0, 3).map((m) => (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        key={m.id}
                        src={`/api/media/${m.id}`}
                        alt={m.evidenceStage}
                        className="aspect-video w-full rounded-xl object-cover border border-zinc-200"
                      />
                    ))}
                  </div>
                ) : null}

                {selectedBundle.aiAssessments[0] ? (
                  <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 text-xs space-y-1">
                    <p className="font-semibold text-[#111214]">
                      Latest AI Assessment (
                      {selectedBundle.aiAssessments[0].modelIdentifier})
                    </p>
                    <p>
                      Status:{" "}
                      {selectedBundle.aiAssessments[0].processingStatus} ·
                      Observations:{" "}
                      {selectedBundle.aiAssessments[0].observations.join("; ") ||
                        "None"}
                    </p>
                  </div>
                ) : null}

                <form onSubmit={handleSaveModeration} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="mod-status"
                        className="block text-xs font-medium text-zinc-700 mb-1"
                      >
                        Lifecycle Status (Allowed Transitions Only)
                      </label>
                      <select
                        id="mod-status"
                        value={modStatus}
                        onChange={(e) =>
                          setModStatus(e.target.value as IncidentStatus)
                        }
                        className="rw-select w-full px-3 text-sm"
                      >
                        {allowedNextStatuses.map((st) => (
                          <option key={st} value={st}>
                            {STATUS_LABELS[st]}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="mod-visibility"
                        className="block text-xs font-medium text-zinc-700 mb-1"
                      >
                        Public Visibility
                      </label>
                      <select
                        id="mod-visibility"
                        value={modVisibility}
                        onChange={(e) =>
                          setModVisibility(e.target.value as IncidentVisibility)
                        }
                        className="rw-select w-full px-3 text-sm"
                      >
                        {INCIDENT_VISIBILITIES.map((v) => (
                          <option key={v} value={v}>
                            {v}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="mod-category"
                        className="block text-xs font-medium text-zinc-700 mb-1"
                      >
                        Damage Category
                      </label>
                      <select
                        id="mod-category"
                        value={modCategory}
                        onChange={(e) =>
                          setModCategory(e.target.value as DamageCategory)
                        }
                        className="rw-select w-full px-3 text-sm"
                      >
                        {DAMAGE_CATEGORIES.map((c) => (
                          <option key={c} value={c}>
                            {DAMAGE_CATEGORY_LABELS[c]}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="mod-severity"
                        className="block text-xs font-medium text-zinc-700 mb-1"
                      >
                        Severity
                      </label>
                      <select
                        id="mod-severity"
                        value={modSeverity}
                        onChange={(e) =>
                          setModSeverity(e.target.value as SeverityLevel)
                        }
                        className="rw-select w-full px-3 text-sm"
                      >
                        {SEVERITY_LEVELS.map((s) => (
                          <option key={s} value={s}>
                            {SEVERITY_LABELS[s]}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {selectedBundle.aiAssessments[0] ? (
                    <label className="inline-flex items-center gap-2 text-xs text-zinc-700">
                      <input
                        type="checkbox"
                        checked={overrideAi}
                        onChange={(e) => setOverrideAi(e.target.checked)}
                        className="h-4 w-4 accent-[#111214]"
                      />
                      Record as explicit human override of AI classification
                    </label>
                  ) : null}

                  <div>
                    <label
                      htmlFor="mod-reason"
                      className="block text-xs font-medium text-zinc-700 mb-1"
                    >
                      Audit Reason (Mandatory) <span aria-hidden="true">*</span>
                    </label>
                    <input
                      id="mod-reason"
                      type="text"
                      required
                      minLength={4}
                      value={modReason}
                      onChange={(e) => setModReason(e.target.value)}
                      placeholder="Explain moderation change, AI override, or status update..."
                      className="rw-input w-full px-3 text-sm"
                    />
                  </div>

                  <Button type="submit" disabled={savingMod}>
                    <Shield className="h-4 w-4" aria-hidden="true" />
                    {savingMod ? "Saving..." : "Apply Audited Update"}
                  </Button>
                </form>
              </Card>

              {/* Repair Verification Audit */}
              {selectedBundle.repairVerifications.length > 0 ? (
                <Card className="p-6 space-y-4">
                  <h3 className="text-base font-semibold text-[#111214]">
                    Repair Verification Audit Queue
                  </h3>
                  {selectedBundle.repairVerifications.map((ver) => (
                    <div
                      key={ver.id}
                      className="rounded-2xl border border-zinc-200 bg-zinc-50 p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span>
                          AI Recommendation:{" "}
                          <VerificationOutcomeBadge
                            outcome={ver.aiRecommendedOutcome}
                          />
                        </span>
                        <span className="font-mono">
                          Decision: <strong>{ver.humanDecision}</strong>
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={`/api/media/${ver.beforeMediaId}`}
                          alt="Before repair"
                          className="aspect-video w-full rounded-xl object-cover border"
                        />
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={`/api/media/${ver.afterMediaId}`}
                          alt="After repair"
                          className="aspect-video w-full rounded-xl object-cover border"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <select
                          aria-label="Human review decision"
                          value={verDecision}
                          onChange={(e) =>
                            setVerDecision(
                              e.target.value as typeof verDecision
                            )
                          }
                          className="rw-select px-3 text-xs"
                        >
                          <option value="ACCEPTED">Accept AI Outcome</option>
                          <option value="OVERRIDDEN">
                            Override AI Outcome (Reason Required)
                          </option>
                          <option value="MORE_PHOTOS_REQUESTED">
                            Request Additional Photos
                          </option>
                          <option value="REJECTED">
                            Reject Insufficient Evidence
                          </option>
                        </select>

                        <select
                          aria-label="Final verification outcome"
                          value={verFinalOutcome}
                          onChange={(e) =>
                            setVerFinalOutcome(
                              e.target.value as VerificationOutcome
                            )
                          }
                          className="rw-select px-3 text-xs"
                        >
                          {VERIFICATION_OUTCOMES.map((o) => (
                            <option key={o} value={o}>
                              {VERIFICATION_OUTCOME_LABELS[o]}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={verReason}
                          onChange={(e) => setVerReason(e.target.value)}
                          placeholder="Audit reason / override justification..."
                          className="rw-input flex-1 px-3 text-xs"
                        />
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => handleReviewVerification(ver.id)}
                        >
                          <CheckCircle2
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          Record Audit
                        </Button>
                      </div>
                    </div>
                  ))}
                </Card>
              ) : null}

              {/* Duplicate Suggestions */}
              {selectedBundle.duplicateSuggestions.length > 0 ? (
                <Card className="p-6 space-y-3">
                  <h3 className="text-base font-semibold text-[#111214]">
                    Duplicate Resolution
                  </h3>
                  {selectedBundle.duplicateSuggestions.map((dup) => (
                    <div
                      key={dup.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-zinc-50 p-3 text-xs"
                    >
                      <div>
                        Candidate{" "}
                        <strong className="font-mono">
                          {dup.candidateIncidentNumber ??
                            dup.candidateIncidentId}
                        </strong>{" "}
                        · {dup.distanceMeters}m ·{" "}
                        <strong>{dup.resolutionStatus}</strong>
                      </div>
                      {dup.resolutionStatus === "PENDING" ? (
                        <div className="flex gap-2">
                          <Button
                            type="button"
                            size="sm"
                            variant="danger"
                            onClick={() =>
                              handleResolveDuplicate(
                                dup.id,
                                "CONFIRMED_DUPLICATE"
                              )
                            }
                          >
                            Merge Duplicate
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              handleResolveDuplicate(dup.id, "DISMISSED")
                            }
                          >
                            Dismiss
                          </Button>
                        </div>
                      ) : null}
                    </div>
                  ))}
                </Card>
              ) : null}

              {/* Official Submission Authority Response */}
              {selectedBundle.officialSubmissions.length > 0 ? (
                <Card className="p-6 space-y-3">
                  <h3 className="text-base font-semibold text-[#111214]">
                    Record Official Authority Response
                  </h3>
                  <div className="text-xs text-zinc-600">
                    Latest submission:{" "}
                    <strong>
                      {selectedBundle.officialSubmissions[0]!.submissionStatus}
                    </strong>{" "}
                    {selectedBundle.officialSubmissions[0]!
                      .externalTicketNumber
                      ? `(Ticket: ${selectedBundle.officialSubmissions[0]!.externalTicketNumber})`
                      : ""}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={authResponseNote}
                      onChange={(e) => setAuthResponseNote(e.target.value)}
                      placeholder="Authority response summary..."
                      className="rw-input sm:col-span-2 px-3 text-xs"
                    />
                    <select
                      aria-label="Next status after authority response"
                      value={authNextStatus}
                      onChange={(e) =>
                        setAuthNextStatus(
                          e.target.value as typeof authNextStatus
                        )
                      }
                      className="rw-select px-3 text-xs"
                    >
                      <option value="UNDER_REVIEW">UNDER_REVIEW</option>
                      <option value="IN_PROGRESS">IN_PROGRESS</option>
                      <option value="REPAIR_CLAIMED">REPAIR_CLAIMED</option>
                    </select>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    disabled={authResponseNote.trim().length < 4}
                    onClick={() =>
                      handleRecordAuthority(
                        selectedBundle.officialSubmissions[0]!.id
                      )
                    }
                  >
                    Save Authority Response
                  </Button>
                </Card>
              ) : null}
            </>
          )}
        </div>
      </div>

      {/* Audit Log */}
      <Card className="p-6">
        <h2 className="text-base font-semibold text-[#111214]">
          Security &amp; Administrative Audit Log
        </h2>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <caption className="sr-only">
              Recent administrative and security audit events
            </caption>
            <thead className="border-b border-zinc-200 font-mono uppercase text-zinc-500">
              <tr>
                <th scope="col" className="py-2 pr-4">
                  Timestamp
                </th>
                <th scope="col" className="py-2 pr-4">
                  Actor
                </th>
                <th scope="col" className="py-2 pr-4">
                  Action
                </th>
                <th scope="col" className="py-2 pr-4">
                  Target
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {auditLogs.map((log) => (
                <tr key={log.id}>
                  <td className="py-2 pr-4 font-mono text-zinc-500 whitespace-nowrap">
                    {formatDateTime(log.createdAt)}
                  </td>
                  <td className="py-2 pr-4 font-mono">{log.actorType}</td>
                  <td className="py-2 pr-4 font-semibold">{log.action}</td>
                  <td className="py-2 pr-4 font-mono text-zinc-600">
                    {log.targetType}:{log.targetId.slice(0, 8)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
