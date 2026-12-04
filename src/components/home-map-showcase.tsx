"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  MapPin,
  ShieldCheck,
} from "lucide-react";
import { getLifecycleStage, HazardMap } from "@/components/hazard-map";
import { Card } from "@/components/ui/card";
import {
  CategoryBadge,
  SeverityBadge,
  StatusBadge,
} from "@/components/ui/status-badges";
import type { PublicIncidentSummary } from "@/lib/domain/types";
import { formatCoords, formatShortDate } from "@/lib/utils";

type StageFilter = "ALL" | "PROBLEM" | "PROCESSING" | "REPAIRED";

export function HomeMapShowcase({
  incidents,
}: {
  incidents: PublicIncidentSummary[];
}) {
  const [stageFilter, setStageFilter] = useState<StageFilter>("ALL");

  const counts = useMemo(() => {
    const c = { ALL: incidents.length, PROBLEM: 0, PROCESSING: 0, REPAIRED: 0 };
    for (const inc of incidents) {
      c[getLifecycleStage(inc.status)]++;
    }
    return c;
  }, [incidents]);

  const filteredIncidents = useMemo(() => {
    if (stageFilter === "ALL") return incidents;
    return incidents.filter(
      (inc) => getLifecycleStage(inc.status) === stageFilter
    );
  }, [incidents, stageFilter]);

  const stages: Array<{
    key: StageFilter;
    step: string;
    label: string;
    desc: string;
    outcomeNote: string;
    dotColor: string;
    ringClass: string;
    icon: typeof AlertTriangle;
  }> = [
    {
      key: "ALL",
      step: "ALL",
      label: "All OpenStreetMap Spots",
      desc: "Complete public street hazard layer",
      outcomeNote: "Viewing every documented road defect across all stages.",
      dotColor: "bg-white/10",
      ringClass: "border-white/20",
      icon: MapPin,
    },
    {
      key: "PROBLEM",
      step: "01",
      label: "Problem Reported",
      desc: "Potholes, cracks & collapses pinned by citizens",
      outcomeNote:
        "Red pins mark active hazards awaiting SP4N-LAPOR! escalation or authority action.",
      dotColor: "bg-[#dc2626]",
      ringClass: "border-red-400/25",
      icon: AlertTriangle,
    },
    {
      key: "PROCESSING",
      step: "02",
      label: "Escalated & In Process",
      desc: "Submitted to SP4N-LAPOR! & under repair review",
      outcomeNote:
        "Indigo pins track incidents with official complaint dossiers, ticket IDs, or active work.",
      dotColor: "bg-[#4f46e5]",
      ringClass: "border-indigo-300/25",
      icon: Clock,
    },
    {
      key: "REPAIRED",
      step: "03",
      label: "Repaired & Audited",
      desc: "Before/after verified + 30/60/90d checks",
      outcomeNote:
        "Green pins mark repairs verified via before-and-after photos and 30/60/90-day durability checks.",
      dotColor: "bg-[#16a34a]",
      ringClass: "border-emerald-300/25",
      icon: CheckCircle2,
    },
  ];

  const activeStage = stages.find((s) => s.key === stageFilter) ?? stages[0]!;

  return (
    <section
      aria-labelledby="home-map-heading"
      className="mx-auto max-w-7xl px-4 sm:px-6 pt-12"
    >
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-[#ff8a8d]">
            OPENSTREETMAP PROBLEM &amp; TRANSITION TRACKER
          </p>
          <h2
            id="home-map-heading"
            className="mt-1 text-3xl sm:text-4xl font-semibold tracking-tight text-white"
          >
            Watch problem spots turn into verified repairs
          </h2>
          <p className="mt-2 max-w-2xl text-sm text-slate-300">
            Every reported road defect appears immediately on OpenStreetMap—then
            transitions visibly through official escalation, active work, and
            independent 30/60/90-day repair verification.
          </p>
        </div>

        <Link
          href="/map"
          className="inline-flex items-center gap-2 rounded-full border border-white/20 glass px-5 py-2.5 text-sm font-semibold text-white hover:bg-white/10 shrink-0"
        >
          Open Fullscreen Map Explorer
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>

      {/* Connected 3-Stage Lifecycle Transition Selector */}
      <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {stages.map((st) => {
          const active = stageFilter === st.key;
          const Icon = st.icon;
          return (
            <button
              key={st.key}
              type="button"
              onClick={() => setStageFilter(st.key)}
              aria-pressed={active}
              className={`text-left rounded-2xl border p-4 transition-all cursor-pointer ${
                active
                  ? "border-white/30 bg-white/10 text-white shadow-lg"
                  : `glass text-white hover:border-white/30 ${st.ringClass}`
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider opacity-85">
                  <span className={`h-2.5 w-2.5 rounded-full ${st.dotColor}`} />
                  {st.step === "ALL" ? "FULL MAP" : `STAGE ${st.step}`}
                </span>
                <Icon className="h-4 w-4 opacity-70" aria-hidden="true" />
              </div>
              <div className="mt-2 flex items-baseline justify-between gap-2">
                <span className="text-sm font-semibold">{st.label}</span>
                <span className="font-mono text-xl font-bold tabular-nums">
                  {counts[st.key]}
                </span>
              </div>
              <p
                className={`mt-1 text-xs ${
                  active ? "text-slate-300" : "text-slate-400"
                }`}
              >
                {st.desc}
              </p>
            </button>
          );
        })}
      </div>

      {/* Active Stage Explanation Strip */}
      <div className="mt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-2xl border border-white/12 glass px-4 py-3 text-xs text-slate-200">
        <span className="inline-flex items-center gap-2 font-medium">
          <span className={`h-2.5 w-2.5 rounded-full ${activeStage.dotColor}`} />
          {activeStage.outcomeNote}
        </span>
        <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-slate-400 shrink-0">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
          Powered directly by OpenStreetMap
        </span>
      </div>

      {/* Pure OpenStreetMap View */}
      <div className="mt-4">
        <HazardMap
          incidents={filteredIncidents}
          mode="view"
          colorBy="lifecycle"
          heightClassName="h-[500px] sm:h-[540px]"
          minHeightPx={480}
        />
      </div>

      {/* Transition Pipeline Cards */}
      <div className="mt-6">
        {filteredIncidents.length === 0 ? (
          <Card className="p-8 text-center">
            <p className="text-sm font-semibold text-white">
              {incidents.length === 0
                ? "No road hazards pinned yet — upload a photo in the hero above to mark the first spot."
                : "No incidents currently in this lifecycle stage."}
            </p>
            <p className="mt-1 text-xs text-slate-300">
              Every new report starts at Stage 01 (Red), moves to Stage 02
              (Indigo) upon SP4N-LAPOR! escalation, and reaches Stage 03 (Green)
              only after before/after photo audit.
            </p>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {filteredIncidents.slice(0, 3).map((inc) => {
              const stage = getLifecycleStage(inc.status);
              return (
                <Card
                  key={inc.id}
                  className="p-4 flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-slate-400">
                        {inc.incidentNumber}
                      </span>
                      <span className="text-xs text-slate-400">
                        {formatShortDate(inc.createdAt)}
                      </span>
                    </div>

                    <div className="mt-2.5 flex items-center gap-1.5">
                      <span className="h-1.5 flex-1 rounded-full bg-[#dc2626]" />
                      <span
                        className={`h-1.5 flex-1 rounded-full ${
                          stage === "PROCESSING" || stage === "REPAIRED"
                            ? "bg-[#4f46e5]"
                            : "bg-white/10"
                        }`}
                      />
                      <span
                        className={`h-1.5 flex-1 rounded-full ${
                          stage === "REPAIRED"
                            ? "bg-[#16a34a]"
                            : "bg-white/10"
                        }`}
                      />
                    </div>

                    <p className="mt-2.5 text-sm font-semibold text-white line-clamp-1">
                      {inc.locationDescription ||
                        inc.roadName ||
                        formatCoords(inc.latitude, inc.longitude)}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <SeverityBadge severity={inc.severity} />
                      <CategoryBadge category={inc.damageType} />
                    </div>
                  </div>

                  <div className="pt-2.5 border-t border-white/10 flex items-center justify-between gap-2">
                    <StatusBadge status={inc.status} />
                    <Link
                      href={`/incidents/${inc.incidentNumber}`}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#ff8a8d] hover:underline"
                    >
                      Inspect
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
