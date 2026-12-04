"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  Camera,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileCheck2,
  Filter,
  List,
  Map as MapIcon,
  RotateCcw,
} from "lucide-react";
import { getLifecycleStage, HazardMap } from "@/components/hazard-map";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  CategoryBadge,
  SeverityBadge,
  StatusBadge,
} from "@/components/ui/status-badges";
import {
  DAMAGE_CATEGORY_LABELS,
  SEVERITY_LABELS,
  STATUS_LABELS,
} from "@/lib/domain/lifecycle";
import {
  DAMAGE_CATEGORIES,
  INCIDENT_STATUSES,
  SEVERITY_LEVELS,
  type PublicIncidentSummary,
  type PublicPlatformStats,
} from "@/lib/domain/types";
import { buildGoogleMapsLink } from "@/lib/geo/spatial";
import { cn, formatCoords, formatShortDate } from "@/lib/utils";

type StageFilter = "ALL" | "PROBLEM" | "PROCESSING" | "REPAIRED";

export function PublicMapExplorer({
  initialItems,
  initialTotal,
  stats,
}: {
  initialItems: PublicIncidentSummary[];
  initialTotal: number;
  stats: PublicPlatformStats;
}) {
  const [items, setItems] = useState<PublicIncidentSummary[]>(initialItems);
  const [total, setTotal] = useState(initialTotal);
  const [page, setPage] = useState(1);
  const [severity, setSeverity] = useState("");
  const [damageType, setDamageType] = useState("");
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [stageFilter, setStageFilter] = useState<StageFilter>("ALL");
  const [useViewportFilter, setUseViewportFilter] = useState(false);
  const [bbox, setBbox] = useState<{
    minLng: number;
    minLat: number;
    maxLng: number;
    maxLat: number;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mobilePane, setMobilePane] = useState<"map" | "list">("map");

  const limit = 24;

  const fetchIncidents = useCallback(
    async (targetPage: number) => {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams();
        params.set("page", String(targetPage));
        params.set("limit", String(limit));
        if (severity) params.set("severity", severity);
        if (damageType) params.set("damageType", damageType);
        if (status) params.set("status", status);
        if (search.trim()) params.set("search", search.trim());
        if (useViewportFilter && bbox) {
          params.set(
            "bbox",
            `${bbox.minLng},${bbox.minLat},${bbox.maxLng},${bbox.maxLat}`
          );
        }

        const res = await fetch(`/api/incidents?${params.toString()}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Gagal memuat data peta.");
        setItems(data.items ?? []);
        setTotal(data.total ?? 0);
        setPage(data.page ?? targetPage);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Gagal memuat insiden peta."
        );
      } finally {
        setLoading(false);
      }
    },
    [bbox, damageType, search, severity, status, useViewportFilter]
  );

  useEffect(() => {
    fetchIncidents(1);
  }, [fetchIncidents]);

  const stageCounts = useMemo(() => {
    const c = { ALL: items.length, PROBLEM: 0, PROCESSING: 0, REPAIRED: 0 };
    for (const inc of items) {
      c[getLifecycleStage(inc.status)]++;
    }
    return c;
  }, [items]);

  const visibleItems = useMemo(() => {
    if (stageFilter === "ALL") return items;
    return items.filter((inc) => getLifecycleStage(inc.status) === stageFilter);
  }, [items, stageFilter]);

  const totalPages = Math.max(1, Math.ceil(total / limit));

  const telemetry = [
    {
      label: "Aktif",
      value: stats.activeHazards,
      icon: Activity,
      tone: "text-[#ff8a8d]",
    },
    {
      label: "Dieskalasi",
      value: stats.escalatedToAuthority,
      icon: FileCheck2,
      tone: "text-indigo-300",
    },
    {
      label: "Terverifikasi",
      value: stats.repairsVerified,
      icon: CheckCircle2,
      tone: "text-[#7dd3a7]",
    },
    {
      label: "30/60/90h",
      value: stats.monitoringCheckpointsActive,
      icon: Clock,
      tone: "text-amber-300",
    },
  ];

  const stagePills: Array<{ key: StageFilter; label: string; dot: string }> = [
    { key: "ALL", label: "Semua", dot: "bg-white/60" },
    { key: "PROBLEM", label: "Dilaporkan", dot: "bg-[#dc2626]" },
    { key: "PROCESSING", label: "Dieskalasi", dot: "bg-[#4f46e5]" },
    { key: "REPAIRED", label: "Terverifikasi", dot: "bg-[#16a34a]" },
  ];

  return (
    <div className="flex flex-1 min-h-0 flex-col gap-2.5 overflow-hidden">
      {/* Compact Header + Live Telemetry */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-3 min-w-0">
          <div className="min-w-0">
            <p className="eyebrow text-[#7dd3a7]">
              OpenStreetMap · Registri Langsung
            </p>
            <h1 className="display-font text-2xl sm:text-3xl tracking-tight text-white leading-tight truncate">
              Peta Bahaya Jalan Publik
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="hidden xl:flex items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.04] px-2 py-1 backdrop-blur-md">
            {telemetry.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.label}
                  className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs"
                >
                  <Icon className={cn("h-3.5 w-3.5", item.tone)} aria-hidden="true" />
                  <span className="font-mono font-bold tabular-nums text-white">
                    {item.value}
                  </span>
                  <span className="text-[11px] text-slate-400">{item.label}</span>
                </div>
              );
            })}
          </div>

          <div
            role="group"
            aria-label="Filter tahap siklus hidup"
            className="hidden sm:inline-flex items-center gap-1 rounded-full border border-white/12 bg-white/[0.04] p-1"
          >
            {stagePills.map((st) => {
              const active = stageFilter === st.key;
              return (
                <button
                  key={st.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setStageFilter(st.key)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer",
                    active
                      ? "bg-white text-[#07100c]"
                      : "text-slate-300 hover:bg-white/10 hover:text-white"
                  )}
                >
                  <span className={cn("h-2 w-2 rounded-full", st.dot)} />
                  <span>{st.label}</span>
                  <span className="font-mono text-[10px] opacity-75 tabular-nums">
                    {stageCounts[st.key]}
                  </span>
                </button>
              );
            })}
          </div>

          <Link
            href="/report"
            className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-full border border-[#ff7a7e]/30 bg-gradient-to-br from-[#ff5a5f] to-[#b31220] px-4 py-1.5 text-xs font-semibold text-white shadow-[0_12px_30px_-14px_rgba(225,29,46,0.75)] transition-all hover:brightness-110"
          >
            <Camera className="h-3.5 w-3.5" aria-hidden="true" />
            Laporkan Bahaya
          </Link>
        </div>
      </div>

      {/* Compact Filter Bar */}
      <Card className="shrink-0 rounded-2xl p-2.5 sm:px-3.5 sm:py-2.5">
        <search>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              fetchIncidents(1);
            }}
            aria-label="Filter bahaya jalan publik"
            className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-12 gap-2 items-center"
          >
            <div className="col-span-2 sm:col-span-1 lg:col-span-3">
              <label htmlFor="filter-keyword" className="visually-hidden">
                Kata kunci atau ID Insiden
              </label>
              <input
                id="filter-keyword"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari ID (RW-...) atau jalan"
                className="rw-input w-full px-3 text-xs sm:text-sm"
              />
            </div>

            <div className="lg:col-span-2">
              <label htmlFor="filter-severity" className="visually-hidden">
                Tingkat Keparahan
              </label>
              <select
                id="filter-severity"
                value={severity}
                onChange={(e) => setSeverity(e.target.value)}
                className="rw-select w-full px-2.5 text-xs sm:text-sm"
              >
                <option value="">Semua tingkat keparahan</option>
                {SEVERITY_LEVELS.map((sev) => (
                  <option key={sev} value={sev}>
                    {SEVERITY_LABELS[sev]}
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-2">
              <label htmlFor="filter-category" className="visually-hidden">
                Jenis Kerusakan
              </label>
              <select
                id="filter-category"
                value={damageType}
                onChange={(e) => setDamageType(e.target.value)}
                className="rw-select w-full px-2.5 text-xs sm:text-sm"
              >
                <option value="">Semua kategori</option>
                {DAMAGE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {DAMAGE_CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-2">
              <label htmlFor="filter-status" className="visually-hidden">
                Status
              </label>
              <select
                id="filter-status"
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="rw-select w-full px-2.5 text-xs sm:text-sm"
              >
                <option value="">Semua status</option>
                {INCIDENT_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {STATUS_LABELS[st]}
                  </option>
                ))}
              </select>
            </div>

            <div className="col-span-2 sm:col-span-3 lg:col-span-3 flex flex-wrap items-center justify-between lg:justify-end gap-2">
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={useViewportFilter}
                  onChange={(e) => setUseViewportFilter(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[#7dd3a7]"
                />
                <span>Dalam tampilan peta</span>
              </label>
              <div className="flex items-center gap-1.5">
                <Button type="submit" size="sm" className="min-h-[38px] px-3.5">
                  <Filter className="h-3.5 w-3.5" aria-hidden="true" />
                  Terapkan
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-label="Atur Ulang Filter"
                  className="min-h-[38px] px-3"
                  onClick={() => {
                    setSeverity("");
                    setDamageType("");
                    setStatus("");
                    setSearch("");
                    setStageFilter("ALL");
                    setUseViewportFilter(false);
                  }}
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              </div>
            </div>
          </form>
        </search>
      </Card>

      {error ? (
        <p
          role="alert"
          className="shrink-0 rounded-xl border border-red-400/25 bg-red-500/10 px-3 py-2 text-xs text-red-200"
        >
          {error}
        </p>
      ) : null}

      {/* Mobile Pane Toggle */}
      <div className="shrink-0 flex lg:hidden items-center justify-between gap-2">
        <div className="inline-flex rounded-full border border-white/15 bg-white/[0.05] p-0.5">
          <button
            type="button"
            onClick={() => setMobilePane("map")}
            aria-pressed={mobilePane === "map"}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium cursor-pointer",
              mobilePane === "map"
                ? "bg-white text-[#07100c]"
                : "text-slate-300"
            )}
          >
            <MapIcon className="h-3.5 w-3.5" aria-hidden="true" />
            Peta
          </button>
          <button
            type="button"
            onClick={() => setMobilePane("list")}
            aria-pressed={mobilePane === "list"}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium cursor-pointer",
              mobilePane === "list"
                ? "bg-white text-[#07100c]"
                : "text-slate-300"
            )}
          >
            <List className="h-3.5 w-3.5" aria-hidden="true" />
            Direktori ({visibleItems.length})
          </button>
        </div>

        <span role="status" aria-live="polite" className="font-mono text-[11px] text-slate-400">
          {loading ? "Memperbarui..." : `${total} insiden`}
        </span>
      </div>

      {/* Main Split Map + Compact Directory */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3 overflow-hidden">
        <div
          className={cn(
            "lg:col-span-8 min-h-0 flex-col",
            mobilePane === "map" ? "flex h-full" : "hidden lg:flex"
          )}
        >
          <HazardMap
            incidents={visibleItems}
            mode="view"
            colorBy={stageFilter === "ALL" ? "severity" : "lifecycle"}
            onBoundsChange={(nextBox) => setBbox(nextBox)}
            fillHeight
          />
        </div>

        <Card
          className={cn(
            "lg:col-span-4 min-h-0 flex-col overflow-hidden rounded-2xl",
            mobilePane === "list" ? "flex h-full" : "hidden lg:flex"
          )}
        >
          <div className="shrink-0 flex items-center justify-between gap-2 border-b border-white/10 px-4 py-2.5">
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-white">
                Direktori Bahaya
              </h2>
              <p role="status" aria-live="polite" className="font-mono text-[11px] text-slate-400 truncate">
                {loading
                  ? "Menyegarkan registri..."
                  : `${visibleItems.length} ditampilkan · ${total} total`}
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="min-h-[32px] px-2.5 text-[11px]"
                disabled={page <= 1 || loading}
                onClick={() => fetchIncidents(page - 1)}
              >
                Sebelumnya
              </Button>
              <span className="font-mono text-[11px] text-slate-300 tabular-nums">
                {page}/{totalPages}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="min-h-[32px] px-2.5 text-[11px]"
                disabled={page >= totalPages || loading}
                onClick={() => fetchIncidents(page + 1)}
              >
                Berikutnya
              </Button>
            </div>
          </div>

          <div className="rw-scroll-panel flex-1 divide-y divide-white/10">
            {visibleItems.length === 0 ? (
              <div className="p-8 text-center">
                <p className="text-sm font-medium text-white">
                  Tidak ada insiden yang cocok dengan filter aktif Anda.
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  Hapus filter atau geser peta keluar untuk menjelajahi titik di sekitar.
                </p>
              </div>
            ) : (
              visibleItems.map((inc) => (
                <article
                  key={inc.id}
                  className="p-3.5 transition-colors hover:bg-white/[0.04]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-semibold text-[#ff8a8d]">
                      {inc.incidentNumber}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {formatShortDate(inc.createdAt)}
                    </span>
                  </div>

                  <p className="mt-1 text-sm font-medium text-white line-clamp-1">
                    {inc.locationDescription ||
                      inc.roadName ||
                      formatCoords(inc.latitude, inc.longitude)}
                  </p>

                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <SeverityBadge severity={inc.severity} className="px-2 py-0 text-[10px]" />
                    <CategoryBadge category={inc.damageType} className="px-2 py-0 text-[10px]" />
                    <StatusBadge status={inc.status} className="px-2 py-0 text-[10px]" />
                  </div>

                  <div className="mt-2.5 flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono text-[11px] text-slate-400">
                      {formatCoords(inc.latitude, inc.longitude)}
                    </span>
                    <div className="flex items-center gap-3">
                      <a
                        href={buildGoogleMapsLink(inc.latitude, inc.longitude)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-slate-300 hover:text-white"
                      >
                        Peta
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                      <Link
                        href={`/incidents/${inc.incidentNumber}`}
                        className="inline-flex items-center gap-1 font-semibold text-[#ff8a8d] hover:underline"
                      >
                        Periksa
                        <ArrowRight className="h-3 w-3" aria-hidden="true" />
                      </Link>
                    </div>
                  </div>
                </article>
              ))
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
