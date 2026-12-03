"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, ExternalLink, Filter } from "lucide-react";
import { HazardMap } from "@/components/hazard-map";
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
} from "@/lib/domain/types";
import { buildGoogleMapsLink } from "@/lib/geo/spatial";
import { formatCoords, formatShortDate } from "@/lib/utils";

export function PublicMapExplorer({
  initialItems,
  initialTotal,
}: {
  initialItems: PublicIncidentSummary[];
  initialTotal: number;
}) {
  const [items, setItems] = useState<PublicIncidentSummary[]>(initialItems);
  const [total, setTotal] = useState(initialTotal);
  const [page, setPage] = useState(1);
  const [severity, setSeverity] = useState("");
  const [damageType, setDamageType] = useState("");
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [useViewportFilter, setUseViewportFilter] = useState(false);
  const [bbox, setBbox] = useState<{
    minLng: number;
    minLat: number;
    maxLng: number;
    maxLat: number;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
        if (!res.ok) throw new Error(data.error || "Failed loading map data.");
        setItems(data.items ?? []);
        setTotal(data.total ?? 0);
        setPage(data.page ?? targetPage);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Failed loading map incidents."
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

  const totalPages = Math.max(1, Math.ceil(total / limit));

  return (
    <div className="space-y-6">
      <Card className="p-4 sm:p-5">
        <search>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              fetchIncidents(1);
            }}
            aria-label="Filter public road hazards"
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
          >
            <div>
              <label
                htmlFor="filter-keyword"
                className="block text-xs font-mono uppercase tracking-wider text-zinc-500 mb-1"
              >
                Keyword / ID
              </label>
              <input
                id="filter-keyword"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="RW-2026... or street"
                className="rw-input w-full px-3 text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="filter-severity"
                className="block text-xs font-mono uppercase tracking-wider text-zinc-500 mb-1"
              >
                Severity
              </label>
              <select
                id="filter-severity"
                value={severity}
                onChange={(e) => setSeverity(e.target.value)}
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

            <div>
              <label
                htmlFor="filter-category"
                className="block text-xs font-mono uppercase tracking-wider text-zinc-500 mb-1"
              >
                Damage Type
              </label>
              <select
                id="filter-category"
                value={damageType}
                onChange={(e) => setDamageType(e.target.value)}
                className="rw-select w-full px-3 text-sm"
              >
                <option value="">All categories</option>
                {DAMAGE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {DAMAGE_CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="filter-status"
                className="block text-xs font-mono uppercase tracking-wider text-zinc-500 mb-1"
              >
                Status
              </label>
              <select
                id="filter-status"
                value={status}
                onChange={(e) => setStatus(e.target.value)}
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

            <div className="flex items-center gap-2">
              <Button type="submit" className="flex-1">
                <Filter className="h-4 w-4" aria-hidden="true" />
                Apply
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setSeverity("");
                  setDamageType("");
                  setStatus("");
                  setSearch("");
                  setUseViewportFilter(false);
                }}
              >
                Reset
              </Button>
            </div>
          </form>
        </search>

        <div className="mt-3 pt-3 border-t border-zinc-100 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-600">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={useViewportFilter}
              onChange={(e) => setUseViewportFilter(e.target.checked)}
              className="h-4 w-4 accent-[#111214]"
            />
            Filter list to current map viewport
          </label>
          <span role="status" aria-live="polite" className="font-mono">
            {loading
              ? "Updating hazard registry..."
              : `Showing ${items.length} of ${total} published incidents (Page ${page}/${totalPages})`}
          </span>
        </div>
      </Card>

      {error ? (
        <p
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900"
        >
          {error}
        </p>
      ) : null}

      <HazardMap
        incidents={items}
        mode="view"
        onBoundsChange={(nextBox) => setBbox(nextBox)}
        heightClassName="h-[460px] sm:h-[520px]"
      />

      {/* Paginated Incident Feed */}
      <section aria-labelledby="filtered-list-heading" className="space-y-4">
        <div className="flex items-center justify-between">
          <h2
            id="filtered-list-heading"
            className="text-xl font-semibold text-[#111214]"
          >
            Hazard Directory
          </h2>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={page <= 1 || loading}
              onClick={() => fetchIncidents(page - 1)}
            >
              Previous
            </Button>
            <span className="font-mono text-xs text-zinc-600">
              {page} / {totalPages}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={page >= totalPages || loading}
              onClick={() => fetchIncidents(page + 1)}
            >
              Next
            </Button>
          </div>
        </div>

        {items.length === 0 ? (
          <Card className="p-8 text-center">
            <p className="text-sm font-medium text-[#111214]">
              No incidents match your active filters.
            </p>
            <p className="mt-1 text-xs text-zinc-500">
              Clear filters or pan out on the map to explore nearby incidents.
            </p>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {items.map((inc) => (
              <Card key={inc.id} className="p-5 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-zinc-500">
                      {inc.incidentNumber}
                    </span>
                    <span className="text-xs text-zinc-500">
                      {formatShortDate(inc.createdAt)}
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <SeverityBadge severity={inc.severity} />
                    <CategoryBadge category={inc.damageType} />
                  </div>
                  <p className="mt-3 text-sm font-medium text-[#111214]">
                    {inc.locationDescription ||
                      inc.roadName ||
                      formatCoords(inc.latitude, inc.longitude)}
                  </p>
                  <p className="mt-1 font-mono text-xs text-zinc-500">
                    {formatCoords(inc.latitude, inc.longitude)}
                  </p>
                </div>

                <div className="mt-4 pt-3 border-t border-zinc-100 flex items-center justify-between gap-2">
                  <StatusBadge status={inc.status} />
                  <div className="flex items-center gap-3">
                    <a
                      href={buildGoogleMapsLink(inc.latitude, inc.longitude)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-zinc-600 hover:text-[#111214]"
                    >
                      Maps
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                    <Link
                      href={`/incidents/${inc.incidentNumber}`}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#e11d2e] hover:underline"
                    >
                      Details
                      <ArrowRight className="h-3 w-3" aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
