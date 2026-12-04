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
  ACTOR_TYPE_LABELS,
  AI_PROCESSING_STATUS_LABELS,
  ALLOWED_STATUS_TRANSITIONS,
  AUDIT_ACTION_LABELS,
  DAMAGE_CATEGORY_LABELS,
  DUPLICATE_RESOLUTION_LABELS,
  EVIDENCE_STAGE_LABELS,
  HUMAN_REVIEW_DECISION_LABELS,
  OFFICIAL_SUBMISSION_STATUS_LABELS,
  SEVERITY_LABELS,
  STATUS_LABELS,
  VERIFICATION_OUTCOME_LABELS,
  VISIBILITY_LABELS,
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
      if (!res.ok) throw new Error(data.error || "Moderasi gagal.");
      setNotice({
        type: "success",
        text: `Memperbarui ${selectedBundle.incident.incidentNumber} dan mencatat log audit.`,
      });
      await Promise.all([loadIncidents(), loadDetail(selectedBundle.incident.id)]);
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Gagal memoderasi insiden.",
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
      if (!res.ok) throw new Error(data.error || "Tinjauan verifikasi gagal.");
      setVerReason("");
      setNotice({
        type: "success",
        text:
          data.checkpointsCreated?.length > 0
            ? "Perbaikan terverifikasi. Titik pemantauan 30/60/90 hari dibuat."
            : "Tinjauan verifikasi perbaikan disimpan.",
      });
      await Promise.all([loadIncidents(), loadDetail(selectedBundle.incident.id)]);
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Gagal meninjau perbaikan.",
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
        text: data.error || "Gagal menyelesaikan duplikat.",
      });
      return;
    }
    setNotice({
      type: "success",
      text: `Saran duplikat ditandai: ${DUPLICATE_RESOLUTION_LABELS[resolutionStatus]}.`,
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
        text: data.error || "Gagal mencatat respons instansi.",
      });
      return;
    }
    setAuthResponseNote("");
    setNotice({
      type: "success",
      text: "Respons instansi tercatat dalam linimasa pengiriman & insiden.",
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
            Konsol Terlindungi · {adminEmail}
          </p>
          <h1 className="display-font text-2xl sm:text-3xl tracking-tight text-white leading-tight truncate">
            Konsol Moderasi &amp; Audit
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="hidden xl:flex items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.04] px-3 py-1 text-xs">
            <span className="px-2">
              <strong className="font-mono text-white tabular-nums">
                {initialStats.totalPublished}
              </strong>{" "}
              <span className="text-slate-400">Dipublikasikan</span>
            </span>
            <span className="h-3 w-px bg-white/15" />
            <span className="px-2">
              <strong className="font-mono text-[#ff8a8d] tabular-nums">
                {initialStats.activeHazards}
              </strong>{" "}
              <span className="text-slate-400">Aktif</span>
            </span>
            <span className="h-3 w-px bg-white/15" />
            <span className="px-2">
              <strong className="font-mono text-indigo-300 tabular-nums">
                {initialStats.escalatedToAuthority}
              </strong>{" "}
              <span className="text-slate-400">Dieskalasi</span>
            </span>
            <span className="h-3 w-px bg-white/15" />
            <span className="px-2">
              <strong className="font-mono text-emerald-300 tabular-nums">
                {initialStats.repairsVerified}
              </strong>{" "}
              <span className="text-slate-400">Terverifikasi</span>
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
            Muat Ulang
          </Button>
          <Button
            type="button"
            variant="default"
            size="sm"
            className="min-h-[36px] px-3 text-xs"
            onClick={handleLogout}
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            Keluar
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
            Tutup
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
                aria-label="Cari ID atau Jalan"
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
                placeholder="Cari RW-2026... atau jalan"
                className="rw-input min-h-[36px] px-3 text-xs"
              />
              <select
                id="adm-status"
                aria-label="Saring berdasarkan status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rw-select min-h-[36px] px-2.5 text-xs"
              >
                <option value="">Semua status</option>
                {INCIDENT_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {STATUS_LABELS[st]}
                  </option>
                ))}
              </select>
              <select
                id="adm-sev"
                aria-label="Saring berdasarkan keparahan"
                value={severityFilter}
                onChange={(e) => setSeverityFilter(e.target.value)}
                className="rw-select min-h-[36px] px-2.5 text-xs"
              >
                <option value="">Semua keparahan</option>
                {SEVERITY_LEVELS.map((sev) => (
                  <option key={sev} value={sev}>
                    {SEVERITY_LABELS[sev]}
                  </option>
                ))}
              </select>
              <Button type="submit" size="sm" className="min-h-[36px] text-xs">
                Terapkan Filter
              </Button>
            </form>
          </search>

          <div
            role="tablist"
            aria-label="Tampilan konsol admin"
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
              Ruang Kerja ({incidents.length})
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
              Log Audit ({auditLogs.length})
            </button>
          </div>
        </div>
      </Card>

      {/* Main Content Area */}
      {view === "audit" ? (
        <Card className="flex-1 min-h-0 flex flex-col rounded-2xl overflow-hidden">
          <div className="shrink-0 border-b border-white/10 px-4 py-2.5 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white">
              Log Audit Keamanan &amp; Administratif
            </h2>
            <span className="font-mono text-[11px] text-slate-400">
              {auditLogs.length} entri terbaru
            </span>
          </div>
          <div className="rw-scroll-panel flex-1">
            <table className="w-full text-left text-xs">
              <caption className="sr-only">
                Peristiwa audit administratif dan keamanan terbaru
              </caption>
              <thead className="sticky top-0 z-10 border-b border-white/12 bg-[#0b1510] font-mono uppercase text-slate-400">
                <tr>
                  <th scope="col" className="px-4 py-2.5">
                    Stempel Waktu
                  </th>
                  <th scope="col" className="px-4 py-2.5">
                    Pelaku
                  </th>
                  <th scope="col" className="px-4 py-2.5">
                    Tindakan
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
                    <td className="px-4 py-2.5 font-mono">
                      {ACTOR_TYPE_LABELS[log.actorType] ?? log.actorType}
                    </td>
                    <td className="px-4 py-2.5 font-semibold text-white">
                      {AUDIT_ACTION_LABELS[log.action] ?? log.action}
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
                  Antrean moderasi insiden MataJalan
                </caption>
                <thead className="sticky top-0 z-10 border-b border-white/12 bg-[#0b1510] text-slate-400 font-mono uppercase">
                  <tr>
                    <th scope="col" className="px-3.5 py-2.5">
                      Insiden
                    </th>
                    <th scope="col" className="px-3.5 py-2.5">
                      Keparahan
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
                        Tidak ada insiden ditemukan.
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
                                [{VISIBILITY_LABELS[inc.visibility] ?? inc.visibility}]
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
                  ? "Memuat catatan audit insiden..."
                  : "Pilih insiden dari antrean untuk diperiksa dan dimoderasi."}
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
                      Publik
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </Link>
                  </div>

                  <div
                    role="tablist"
                    aria-label="Tab pemeriksa"
                    className="inline-flex items-center gap-1 rounded-xl border border-white/12 bg-white/[0.04] p-0.5"
                  >
                    {(
                      [
                        { key: "moderate", label: "Moderasi" },
                        {
                          key: "verifications",
                          label: `Perbaikan (${selectedBundle.repairVerifications.length})`,
                        },
                        {
                          key: "duplicates",
                          label: `Duplikat (${selectedBundle.duplicateSuggestions.length})`,
                        },
                        {
                          key: "authority",
                          label: `Instansi (${selectedBundle.officialSubmissions.length})`,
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
                              alt={
                                EVIDENCE_STAGE_LABELS[m.evidenceStage] ??
                                m.evidenceStage
                              }
                              className="aspect-video w-full rounded-xl object-cover border border-white/12"
                            />
                          ))}
                        </div>
                      ) : null}

                      {selectedBundle.aiAssessments[0] ? (
                        <div className="rounded-xl border border-white/12 bg-white/[0.045] p-3 text-xs space-y-1">
                          <p className="font-semibold text-white">
                            Penilaian AI (
                            {selectedBundle.aiAssessments[0].modelIdentifier})
                          </p>
                          <p className="text-slate-300">
                            {AI_PROCESSING_STATUS_LABELS[
                              selectedBundle.aiAssessments[0].processingStatus
                            ] ??
                              selectedBundle.aiAssessments[0]
                                .processingStatus}{" "}
                            ·{" "}
                            {selectedBundle.aiAssessments[0].observations.join(
                              "; "
                            ) || "Tidak ada observasi"}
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
                              Status Siklus Hidup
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
                              Visibilitas Publik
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
                                  {VISIBILITY_LABELS[v]}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label
                              htmlFor="mod-category"
                              className="block text-[11px] font-medium text-slate-300 mb-1"
                            >
                              Kategori Kerusakan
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
                              Keparahan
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
                            Catat sebagai penimpaan manusia eksplisit atas klasifikasi AI
                          </label>
                        ) : null}

                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            id="mod-reason"
                            type="text"
                            required
                            minLength={4}
                            aria-label="Alasan audit"
                            value={modReason}
                            onChange={(e) => setModReason(e.target.value)}
                            placeholder="Alasan audit wajib (min 4 karakter)..."
                            className="rw-input min-h-[38px] flex-1 px-3 text-xs"
                          />
                          <Button
                            type="submit"
                            size="sm"
                            disabled={savingMod}
                            className="min-h-[38px] px-4 text-xs shrink-0"
                          >
                            <Shield className="h-3.5 w-3.5" aria-hidden="true" />
                            {savingMod ? "Menyimpan..." : "Terapkan Pembaruan"}
                          </Button>
                        </div>
                      </form>
                    </>
                  ) : null}

                  {inspectorTab === "verifications" ? (
                    selectedBundle.repairVerifications.length === 0 ? (
                      <p className="py-8 text-center text-xs text-slate-400">
                        Belum ada perbandingan verifikasi perbaikan yang dikirim
                        untuk insiden ini.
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
                                Rekomendasi AI:{" "}
                                <VerificationOutcomeBadge
                                  outcome={ver.aiRecommendedOutcome}
                                />
                              </span>
                              <span className="font-mono">
                                Keputusan:{" "}
                                <strong>
                                  {HUMAN_REVIEW_DECISION_LABELS[
                                    ver.humanDecision
                                  ] ?? ver.humanDecision}
                                </strong>
                              </span>
                            </div>

                            <div className="grid grid-cols-2 gap-2.5">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={`/api/media/${ver.beforeMediaId}`}
                                alt="Sebelum perbaikan"
                                className="aspect-video w-full rounded-lg object-cover border border-white/12"
                              />
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={`/api/media/${ver.afterMediaId}`}
                                alt="Sesudah perbaikan"
                                className="aspect-video w-full rounded-lg object-cover border border-white/12"
                              />
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <select
                                aria-label="Keputusan tinjauan manusia"
                                value={verDecision}
                                onChange={(e) =>
                                  setVerDecision(
                                    e.target.value as typeof verDecision
                                  )
                                }
                                className="rw-select min-h-[36px] px-2.5 text-xs"
                              >
                                <option value="ACCEPTED">
                                  Terima Hasil AI
                                </option>
                                <option value="OVERRIDDEN">
                                  Timpa Hasil AI
                                </option>
                                <option value="MORE_PHOTOS_REQUESTED">
                                  Minta Foto Tambahan
                                </option>
                                <option value="REJECTED">
                                  Tolak Bukti
                                </option>
                              </select>

                              <select
                                aria-label="Hasil verifikasi akhir"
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
                                placeholder="Alasan audit / justifikasi penimpaan..."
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
                                Catat Audit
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
                        Tidak ada kandidat duplikat yang ditandai untuk insiden
                        ini.
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {selectedBundle.duplicateSuggestions.map((dup) => (
                          <div
                            key={dup.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/12 bg-white/[0.045] p-3 text-xs"
                          >
                            <div>
                              Kandidat{" "}
                              <strong className="font-mono">
                                {dup.candidateIncidentNumber ??
                                  dup.candidateIncidentId}
                              </strong>{" "}
                              · {dup.distanceMeters} m ·{" "}
                              <strong>
                                {DUPLICATE_RESOLUTION_LABELS[
                                  dup.resolutionStatus
                                ] ?? dup.resolutionStatus}
                              </strong>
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
                                  Gabungkan Duplikat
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
                                  Abaikan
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
                        Belum ada dossier pengiriman SP4N-LAPOR! yang dibuat
                        untuk insiden ini.
                      </p>
                    ) : (
                      <div className="space-y-3">
                        <div className="rounded-xl border border-white/12 bg-white/[0.045] p-3 text-xs">
                          Pengiriman terbaru:{" "}
                          <strong>
                            {OFFICIAL_SUBMISSION_STATUS_LABELS[
                              selectedBundle.officialSubmissions[0]!
                                .submissionStatus
                            ] ??
                              selectedBundle.officialSubmissions[0]!
                                .submissionStatus}
                          </strong>{" "}
                          {selectedBundle.officialSubmissions[0]!
                            .externalTicketNumber
                            ? `(Tiket: ${selectedBundle.officialSubmissions[0]!.externalTicketNumber})`
                            : ""}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <input
                            type="text"
                            value={authResponseNote}
                            onChange={(e) => setAuthResponseNote(e.target.value)}
                            placeholder="Ringkasan respons instansi..."
                            className="rw-input min-h-[36px] sm:col-span-2 px-3 text-xs"
                          />
                          <select
                            aria-label="Status berikutnya setelah respons instansi"
                            value={authNextStatus}
                            onChange={(e) =>
                              setAuthNextStatus(
                                e.target.value as typeof authNextStatus
                              )
                            }
                            className="rw-select min-h-[36px] px-2.5 text-xs"
                          >
                            <option value="UNDER_REVIEW">
                              {STATUS_LABELS.UNDER_REVIEW}
                            </option>
                            <option value="IN_PROGRESS">
                              {STATUS_LABELS.IN_PROGRESS}
                            </option>
                            <option value="REPAIR_CLAIMED">
                              {STATUS_LABELS.REPAIR_CLAIMED}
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
                          Simpan Respons Instansi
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
