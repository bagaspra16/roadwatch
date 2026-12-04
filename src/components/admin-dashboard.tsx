"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  ExternalLink,
  History,
  LayoutGrid,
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
import { cn, formatDateTime, formatShortDate } from "@/lib/utils";

type AdminView = "workspace" | "audit";
type InspectorTab = "moderate" | "verifications" | "duplicates" | "authority";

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
  const [view, setView] = useState<AdminView>("workspace");
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>("moderate");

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
      setInspectorTab("moderate");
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
    <div className="flex flex-1 min-h-0 flex-col gap-2.5 overflow-hidden">
      {/* Compact Header + Operational KPIs */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2.5">
        <div className="min-w-0">
          <p className="eyebrow text-[#ff8a8d]">
            Protected Console · {adminEmail}
          </p>
          <h1 className="display-font text-2xl sm:text-3xl tracking-tight text-white leading-tight truncate">
            Moderation &amp; Audit Console
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="hidden xl:flex items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.04] px-3 py-1 text-xs">
            <span className="px-2">
              <strong className="font-mono text-white tabular-nums">
                {initialStats.totalPublished}
              </strong>{" "}
              <span className="text-slate-400">Published</span>
            </span>
            <span className="h-3 w-px bg-white/15" />
            <span className="px-2">
              <strong className="font-mono text-[#ff8a8d] tabular-nums">
                {initialStats.activeHazards}
              </strong>{" "}
              <span className="text-slate-400">Active</span>
            </span>
            <span className="h-3 w-px bg-white/15" />
            <span className="px-2">
              <strong className="font-mono text-indigo-300 tabular-nums">
                {initialStats.escalatedToAuthority}
              </strong>{" "}
              <span className="text-slate-400">Escalated</span>
            </span>
            <span className="h-3 w-px bg-white/15" />
            <span className="px-2">
              <strong className="font-mono text-emerald-300 tabular-nums">
                {initialStats.repairsVerified}
              </strong>{" "}
              <span className="text-slate-400">Verified</span>
            </span>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            className="min-h-[36px] px-3 text-xs"
            onClick={loadIncidents}
            disabled={loadingList}
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh
          </Button>
          <Button
            type="button"
            variant="default"
            size="sm"
            className="min-h-[36px] px-3 text-xs"
            onClick={handleLogout}
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            Sign Out
          </Button>
        </div>
      </div>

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
            className="font-mono text-[10px] uppercase opacity-75 hover:opacity-100 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {/* Compact Filter & View Switcher Bar */}
      <Card className="shrink-0 rounded-2xl p-2.5 sm:px-3.5 sm:py-2.5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2">
          <search className="flex-1">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                loadIncidents();
              }}
              className="grid grid-cols-2 sm:grid-cols-4 gap-2 items-center"
            >
              <input
                id="adm-search"
                type="search"
                aria-label="Search ID or Road"
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
                placeholder="Search RW-2026... or road"
                className="rw-input min-h-[36px] px-3 text-xs"
              />
              <select
                id="adm-status"
                aria-label="Filter by status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rw-select min-h-[36px] px-2.5 text-xs"
              >
                <option value="">All statuses</option>
                {INCIDENT_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {STATUS_LABELS[st]}
                  </option>
                ))}
              </select>
              <select
                id="adm-sev"
                aria-label="Filter by severity"
                value={severityFilter}
                onChange={(e) => setSeverityFilter(e.target.value)}
                className="rw-select min-h-[36px] px-2.5 text-xs"
              >
                <option value="">All severities</option>
                {SEVERITY_LEVELS.map((sev) => (
                  <option key={sev} value={sev}>
                    {SEVERITY_LABELS[sev]}
                  </option>
                ))}
              </select>
              <Button type="submit" size="sm" className="min-h-[36px] text-xs">
                Apply Filters
              </Button>
            </form>
          </search>

          <div
            role="tablist"
            aria-label="Admin console views"
            className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-white/12 bg-white/[0.04] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={view === "workspace"}
              onClick={() => setView("workspace")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer",
                view === "workspace"
                  ? "bg-white text-[#07100c]"
                  : "text-slate-300 hover:text-white"
              )}
            >
              <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
              Workspace ({incidents.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={view === "audit"}
              onClick={() => setView("audit")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer",
                view === "audit"
                  ? "bg-white text-[#07100c]"
                  : "text-slate-300 hover:text-white"
              )}
            >
              <History className="h-3.5 w-3.5" aria-hidden="true" />
              Audit Log ({auditLogs.length})
            </button>
          </div>
        </div>
      </Card>

      {/* Main Content Area */}
      {view === "audit" ? (
        <Card className="flex-1 min-h-0 flex flex-col rounded-2xl overflow-hidden">
          <div className="shrink-0 border-b border-white/10 px-4 py-2.5 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white">
              Security &amp; Administrative Audit Log
            </h2>
            <span className="font-mono text-[11px] text-slate-400">
              Latest {auditLogs.length} entries
            </span>
          </div>
          <div className="rw-scroll-panel flex-1">
            <table className="w-full text-left text-xs">
              <caption className="sr-only">
                Recent administrative and security audit events
              </caption>
              <thead className="sticky top-0 z-10 border-b border-white/12 bg-[#0b1510] font-mono uppercase text-slate-400">
                <tr>
                  <th scope="col" className="px-4 py-2.5">
                    Timestamp
                  </th>
                  <th scope="col" className="px-4 py-2.5">
                    Actor
                  </th>
                  <th scope="col" className="px-4 py-2.5">
                    Action
                  </th>
                  <th scope="col" className="px-4 py-2.5">
                    Target
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {auditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-white/[0.04]">
                    <td className="px-4 py-2.5 font-mono text-slate-400 whitespace-nowrap">
                      {formatDateTime(log.createdAt)}
                    </td>
                    <td className="px-4 py-2.5 font-mono">{log.actorType}</td>
                    <td className="px-4 py-2.5 font-semibold text-white">
                      {log.action}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-slate-300">
                      {log.targetType}:{log.targetId.slice(0, 8)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3 overflow-hidden">
          {/* Left: Incident Queue */}
          <Card className="lg:col-span-5 min-h-[180px] lg:min-h-0 flex flex-col rounded-2xl overflow-hidden">
            <div className="rw-scroll-panel flex-1">
              <table className="w-full text-left text-xs">
                <caption className="sr-only">
                  ROADWATCH incident moderation queue
                </caption>
                <thead className="sticky top-0 z-10 border-b border-white/12 bg-[#0b1510] text-slate-400 font-mono uppercase">
                  <tr>
                    <th scope="col" className="px-3.5 py-2.5">
                      Incident
                    </th>
                    <th scope="col" className="px-3.5 py-2.5">
                      Severity
                    </th>
                    <th scope="col" className="px-3.5 py-2.5">
                      Status
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {incidents.length === 0 ? (
                    <tr>
                      <td
                        colSpan={3}
                        className="px-4 py-8 text-center text-slate-400"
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
                            active ? "bg-white/[0.08]" : "hover:bg-white/[0.04]"
                          }
                        >
                          <td className="px-3.5 py-2.5">
                            <button
                              type="button"
                              onClick={() => setSelectedId(inc.id)}
                              className="text-left font-mono font-semibold text-white hover:text-[#ff8a8d] cursor-pointer"
                            >
                              {inc.incidentNumber}
                            </button>
                            <div className="text-[11px] text-slate-400 truncate max-w-[160px]">
                              {inc.roadName ||
                                inc.locationDescription ||
                                formatShortDate(inc.createdAt)}
                            </div>
                          </td>
                          <td className="px-3.5 py-2.5">
                            <SeverityBadge
                              severity={inc.severity}
                              className="px-2 py-0 text-[10px]"
                            />
                          </td>
                          <td className="px-3.5 py-2.5">
                            <StatusBadge
                              status={inc.status}
                              className="px-2 py-0 text-[10px]"
                            />
                            {inc.visibility !== "PUBLIC" ? (
                              <span className="ml-1 font-mono text-[10px] text-red-300">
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

          {/* Right: Selected Incident Inspector */}
          <Card className="lg:col-span-7 min-h-0 flex flex-col rounded-2xl overflow-hidden">
            {loadingDetail || !selectedBundle ? (
              <div className="flex-1 flex items-center justify-center p-6 text-xs sm:text-sm text-slate-400">
                {loadingDetail
                  ? "Loading incident audit record..."
                  : "Select an incident from the queue to inspect and moderate."}
              </div>
            ) : (
              <>
                <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-2.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono text-xs font-bold text-[#ff8a8d]">
                      {selectedBundle.incident.incidentNumber}
                    </span>
                    <StatusBadge
                      status={selectedBundle.incident.status}
                      className="text-[10px]"
                    />
                    <Link
                      href={`/incidents/${selectedBundle.incident.incidentNumber}`}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-300 hover:text-white underline underline-offset-2"
                    >
                      Public
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </Link>
                  </div>

                  <div
                    role="tablist"
                    aria-label="Inspector tabs"
                    className="inline-flex items-center gap-1 rounded-xl border border-white/12 bg-white/[0.04] p-0.5"
                  >
                    {(
                      [
                        { key: "moderate", label: "Moderate" },
                        {
                          key: "verifications",
                          label: `Repairs (${selectedBundle.repairVerifications.length})`,
                        },
                        {
                          key: "duplicates",
                          label: `Dupes (${selectedBundle.duplicateSuggestions.length})`,
                        },
                        {
                          key: "authority",
                          label: `Authority (${selectedBundle.officialSubmissions.length})`,
                        },
                      ] as const
                    ).map((t) => (
                      <button
                        key={t.key}
                        type="button"
                        role="tab"
                        aria-selected={inspectorTab === t.key}
                        onClick={() => setInspectorTab(t.key)}
                        className={cn(
                          "rounded-lg px-2.5 py-1 text-[11px] font-medium cursor-pointer",
                          inspectorTab === t.key
                            ? "bg-white text-[#07100c]"
                            : "text-slate-300 hover:text-white"
                        )}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="rw-scroll-panel flex-1 p-4 space-y-3">
                  {inspectorTab === "moderate" ? (
                    <>
                      {selectedBundle.media[0] ? (
                        <div className="grid grid-cols-3 gap-2">
                          {selectedBundle.media.slice(0, 3).map((m) => (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img
                              key={m.id}
                              src={`/api/media/${m.id}`}
                              alt={m.evidenceStage}
                              className="aspect-video w-full rounded-xl object-cover border border-white/12"
                            />
                          ))}
                        </div>
                      ) : null}

                      {selectedBundle.aiAssessments[0] ? (
                        <div className="rounded-xl border border-white/12 bg-white/[0.045] p-3 text-xs space-y-1">
                          <p className="font-semibold text-white">
                            AI Assessment (
                            {selectedBundle.aiAssessments[0].modelIdentifier})
                          </p>
                          <p className="text-slate-300">
                            {selectedBundle.aiAssessments[0].processingStatus} ·{" "}
                            {selectedBundle.aiAssessments[0].observations.join(
                              "; "
                            ) || "No observations"}
                          </p>
                        </div>
                      ) : null}

                      <form onSubmit={handleSaveModeration} className="space-y-3">
                        <div className="grid grid-cols-2 gap-2.5">
                          <div>
                            <label
                              htmlFor="mod-status"
                              className="block text-[11px] font-medium text-slate-300 mb-1"
                            >
                              Lifecycle Status
                            </label>
                            <select
                              id="mod-status"
                              value={modStatus}
                              onChange={(e) =>
                                setModStatus(e.target.value as IncidentStatus)
                              }
                              className="rw-select min-h-[36px] w-full px-2.5 text-xs"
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
                              className="block text-[11px] font-medium text-slate-300 mb-1"
                            >
                              Public Visibility
                            </label>
                            <select
                              id="mod-visibility"
                              value={modVisibility}
                              onChange={(e) =>
                                setModVisibility(
                                  e.target.value as IncidentVisibility
                                )
                              }
                              className="rw-select min-h-[36px] w-full px-2.5 text-xs"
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
                              className="block text-[11px] font-medium text-slate-300 mb-1"
                            >
                              Damage Category
                            </label>
                            <select
                              id="mod-category"
                              value={modCategory}
                              onChange={(e) =>
                                setModCategory(e.target.value as DamageCategory)
                              }
                              className="rw-select min-h-[36px] w-full px-2.5 text-xs"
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
                              className="block text-[11px] font-medium text-slate-300 mb-1"
                            >
                              Severity
                            </label>
                            <select
                              id="mod-severity"
                              value={modSeverity}
                              onChange={(e) =>
                                setModSeverity(e.target.value as SeverityLevel)
                              }
                              className="rw-select min-h-[36px] w-full px-2.5 text-xs"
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
                          <label className="inline-flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={overrideAi}
                              onChange={(e) => setOverrideAi(e.target.checked)}
                              className="h-3.5 w-3.5 accent-[#7dd3a7]"
                            />
                            Record as explicit human override of AI classification
                          </label>
                        ) : null}

                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            id="mod-reason"
                            type="text"
                            required
                            minLength={4}
                            aria-label="Audit reason"
                            value={modReason}
                            onChange={(e) => setModReason(e.target.value)}
                            placeholder="Mandatory audit reason (min 4 chars)..."
                            className="rw-input min-h-[38px] flex-1 px-3 text-xs"
                          />
                          <Button
                            type="submit"
                            size="sm"
                            disabled={savingMod}
                            className="min-h-[38px] px-4 text-xs shrink-0"
                          >
                            <Shield className="h-3.5 w-3.5" aria-hidden="true" />
                            {savingMod ? "Saving..." : "Apply Update"}
                          </Button>
                        </div>
                      </form>
                    </>
                  ) : null}

                  {inspectorTab === "verifications" ? (
                    selectedBundle.repairVerifications.length === 0 ? (
                      <p className="py-8 text-center text-xs text-slate-400">
                        No repair verification comparisons submitted for this
                        incident.
                      </p>
                    ) : (
                      <div className="space-y-3">
                        {selectedBundle.repairVerifications.map((ver) => (
                          <div
                            key={ver.id}
                            className="rounded-xl border border-white/12 bg-white/[0.045] p-3.5 space-y-2.5"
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

                            <div className="grid grid-cols-2 gap-2.5">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={`/api/media/${ver.beforeMediaId}`}
                                alt="Before repair"
                                className="aspect-video w-full rounded-lg object-cover border border-white/12"
                              />
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={`/api/media/${ver.afterMediaId}`}
                                alt="After repair"
                                className="aspect-video w-full rounded-lg object-cover border border-white/12"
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
                                className="rw-select min-h-[36px] px-2.5 text-xs"
                              >
                                <option value="ACCEPTED">
                                  Accept AI Outcome
                                </option>
                                <option value="OVERRIDDEN">
                                  Override AI Outcome
                                </option>
                                <option value="MORE_PHOTOS_REQUESTED">
                                  Request More Photos
                                </option>
                                <option value="REJECTED">
                                  Reject Evidence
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
                                className="rw-select min-h-[36px] px-2.5 text-xs"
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
                                className="rw-input min-h-[36px] flex-1 px-3 text-xs"
                              />
                              <Button
                                type="button"
                                size="sm"
                                className="min-h-[36px] text-xs"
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
                      </div>
                    )
                  ) : null}

                  {inspectorTab === "duplicates" ? (
                    selectedBundle.duplicateSuggestions.length === 0 ? (
                      <p className="py-8 text-center text-xs text-slate-400">
                        No duplicate candidates flagged for this incident.
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {selectedBundle.duplicateSuggestions.map((dup) => (
                          <div
                            key={dup.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/12 bg-white/[0.045] p-3 text-xs"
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
                                  className="min-h-[32px] text-xs"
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
                                  className="min-h-[32px] text-xs"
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
                      </div>
                    )
                  ) : null}

                  {inspectorTab === "authority" ? (
                    selectedBundle.officialSubmissions.length === 0 ? (
                      <p className="py-8 text-center text-xs text-slate-400">
                        No SP4N-LAPOR! submission dossier created yet for this
                        incident.
                      </p>
                    ) : (
                      <div className="space-y-3">
                        <div className="rounded-xl border border-white/12 bg-white/[0.045] p-3 text-xs">
                          Latest submission:{" "}
                          <strong>
                            {
                              selectedBundle.officialSubmissions[0]!
                                .submissionStatus
                            }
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
                            className="rw-input min-h-[36px] sm:col-span-2 px-3 text-xs"
                          />
                          <select
                            aria-label="Next status after authority response"
                            value={authNextStatus}
                            onChange={(e) =>
                              setAuthNextStatus(
                                e.target.value as typeof authNextStatus
                              )
                            }
                            className="rw-select min-h-[36px] px-2.5 text-xs"
                          >
                            <option value="UNDER_REVIEW">UNDER_REVIEW</option>
                            <option value="IN_PROGRESS">IN_PROGRESS</option>
                            <option value="REPAIR_CLAIMED">
                              REPAIR_CLAIMED
                            </option>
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
                      </div>
                    )
                  ) : null}
                </div>
              </>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
