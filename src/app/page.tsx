import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Clock,
  FileCheck2,
  MapPin,
  ShieldCheck,
} from "lucide-react";
import { HeroQuickReport } from "@/components/hero-quick-report";
import { HomeMapShowcase } from "@/components/home-map-showcase";
import { Card } from "@/components/ui/card";
import { getRepository } from "@/lib/repositories";

async function LiveHomeTelemetryAndMap() {
  await connection();
  const repo = getRepository();
  const [stats, mapFeed] = await Promise.all([
    repo.getPublicPlatformStats(),
    repo.listPublicIncidents({ page: 1, limit: 60 }),
  ]);

  const statCards = [
    {
      label: "PROBLEM SPOTS REPORTED",
      value: stats.activeHazards,
      suffix: "+",
      sub: `${stats.criticalCount} critical · ${stats.highCount} high`,
      icon: Activity,
    },
    {
      label: "ESCALATED TO AUTHORITY",
      value: stats.escalatedToAuthority,
      suffix: "",
      sub: "SP4N-LAPOR! / road agency",
      icon: FileCheck2,
    },
    {
      label: "REPAIRS VERIFIED",
      value: stats.repairsVerified,
      suffix: "",
      sub: "Before/after audited",
      icon: CheckCircle2,
    },
    {
      label: "MONITORING CHECKPOINTS",
      value: stats.monitoringCheckpointsActive,
      suffix: "",
      sub: "30 / 60 / 90-day cadence",
      icon: Clock,
    },
  ];

  return (
    <>
      {/* 4 Telemetry KPI Cards (clean editorial layout) */}
      <section
        aria-labelledby="metrics-heading"
        className="mx-auto max-w-7xl px-4 sm:px-6 pt-10"
      >
        <h2 id="metrics-heading" className="visually-hidden">
          Live Public Accountability Metrics
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {statCards.map((item) => {
            const Icon = item.icon;
            return (
              <Card key={item.label} className="p-5 sm:p-6">
                <div className="flex items-center justify-between text-zinc-500">
                  <span className="font-mono text-[11px] font-medium uppercase tracking-widest">
                    {item.label}
                  </span>
                  <Icon className="h-4 w-4 text-zinc-400" aria-hidden="true" />
                </div>
                <p className="mt-4 text-4xl sm:text-5xl font-semibold tracking-tight tabular-nums text-[#111214]">
                  {item.value}
                  {item.suffix ? (
                    <span className="text-[#e11d2e]">{item.suffix}</span>
                  ) : null}
                </p>
                <p className="mt-2 text-xs text-zinc-500">{item.sub}</p>
              </Card>
            );
          })}
        </div>
      </section>

      {/* Primary Focus: Interactive Street Map & Transition Pipeline */}
      <HomeMapShowcase incidents={mapFeed.items} />
    </>
  );
}

export default function HomePage() {
  const workflowSteps = [
    {
      step: "01",
      title: "Spot & Upload Hazard",
      body: "Capture a damaged road photo right from the hero above. Zero account or login required.",
    },
    {
      step: "02",
      title: "Pin on Public Map",
      body: "AI visual triage structures damage type and severity while placing a public GPS marker.",
    },
    {
      step: "03",
      title: "Escalate & Process",
      body: "Generate a ready-to-submit SP4N-LAPOR! dossier and log official ticket references.",
    },
    {
      step: "04",
      title: "Verify & Monitor 30/60/90d",
      body: "Compare before/after repair photos and track pavement durability over 90 days.",
    },
  ];

  return (
    <div className="pb-12">
      {/* Hero Section: Focused Directly on Quick Report Upload */}
      <section className="mx-auto max-w-7xl px-3 sm:px-6 pt-2">
        <div className="relative overflow-hidden rounded-[28px] bg-[#111214] text-white px-6 py-10 sm:px-10 sm:py-12 lg:px-12 lg:py-14 shadow-xl">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-20"
            style={{
              backgroundImage:
                "linear-gradient(to right, rgba(255,255,255,0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.08) 1px, transparent 1px)",
              backgroundSize: "48px 48px",
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-[#e11d2e]/25 blur-3xl"
          />

          <div className="relative grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            <div className="lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-xs font-mono uppercase tracking-wider text-zinc-200">
                <span
                  className="h-2 w-2 rounded-full bg-[#e11d2e]"
                  aria-hidden="true"
                />
                Road Intelligence &amp; Public Accountability
              </div>

              <h1 className="mt-5 text-4xl sm:text-5xl font-semibold tracking-tight leading-[1.05]">
                Potholes Don&apos;t Fix Themselves.
                <br />
                Pin Them. Escalate Them.
                <br />
                Audit Every Repair.
              </h1>

              <p className="mt-4 max-w-xl text-base text-zinc-300 leading-relaxed">
                Snap a damaged road photo right here—no account, no login, under
                two minutes. ROADWATCH curates the street location via
                OpenStreetMap, prepares your SP4N-LAPOR! complaint dossier, and
                audits the repair at 30, 60, and 90 days.
              </p>

              {/* 3-Step Micro-Hook */}
              <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-2.5 max-w-xl text-xs">
                <div className="rounded-xl border border-white/10 bg-white/5 px-3 py-2.5">
                  <span className="font-mono text-[10px] text-[#e11d2e] font-bold">
                    01 · SPOT
                  </span>
                  <p className="mt-0.5 text-zinc-200 font-medium">
                    Upload photo &amp; pin OSM coordinates
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/5 px-3 py-2.5">
                  <span className="font-mono text-[10px] text-indigo-300 font-bold">
                    02 · PROCESS
                  </span>
                  <p className="mt-0.5 text-zinc-200 font-medium">
                    Escalate SP4N-LAPOR! &amp; log ticket
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/5 px-3 py-2.5">
                  <span className="font-mono text-[10px] text-emerald-300 font-bold">
                    03 · VERIFY
                  </span>
                  <p className="mt-0.5 text-zinc-200 font-medium">
                    Before/after audit + 30/60/90d check
                  </p>
                </div>
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-3">
                <a
                  href="#home-map-heading"
                  className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-5 py-3 text-sm font-semibold text-white hover:bg-white/20 transition-colors min-h-[46px]"
                >
                  <MapPin className="h-4 w-4 text-[#e11d2e]" aria-hidden="true" />
                  View Problem Map Below
                </a>
                <Link
                  href="/track"
                  className="inline-flex items-center gap-1.5 rounded-full px-4 py-3 text-sm font-medium text-zinc-300 hover:text-white underline underline-offset-4 min-h-[46px]"
                >
                  Track Existing Report
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>

              <div className="mt-8 pt-5 border-t border-white/10 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-zinc-400">
                <span className="inline-flex items-center gap-2">
                  <ShieldCheck
                    className="h-4 w-4 text-[#e11d2e]"
                    aria-hidden="true"
                  />
                  100% Anonymous (No Account Needed)
                </span>
                <span>Complements SP4N-LAPOR! Official Channels</span>
              </div>
            </div>

            {/* Direct Hero Quick Upload Widget */}
            <div className="lg:col-span-5">
              <HeroQuickReport />
            </div>
          </div>
        </div>
      </section>

      {/* Live Metrics + Interactive Problem Map & Transition Pipeline */}
      <Suspense
        fallback={
          <section className="mx-auto max-w-7xl px-4 sm:px-6 pt-10 space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-32 rounded-2xl border border-zinc-200 bg-white animate-pulse"
                />
              ))}
            </div>
            <div className="h-[480px] rounded-2xl border border-zinc-200 bg-white animate-pulse" />
          </section>
        }
      >
        <LiveHomeTelemetryAndMap />
      </Suspense>

      {/* 4-Stage Transition Chain */}
      <section
        aria-labelledby="how-it-works-heading"
        className="mx-auto max-w-7xl px-4 sm:px-6 pt-12"
      >
        <div className="rounded-3xl border border-zinc-200 bg-white p-6 sm:p-10">
          <p className="font-mono text-xs uppercase tracking-widest text-zinc-500">
            END-TO-END TRANSITION PIPELINE
          </p>
          <h2
            id="how-it-works-heading"
            className="mt-1 text-2xl sm:text-3xl font-semibold tracking-tight text-[#111214]"
          >
            From street hazard pin to verified pavement repair
          </h2>

          <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {workflowSteps.map((w) => (
              <div key={w.step} className="border-t-2 border-zinc-900 pt-4">
                <span className="font-mono text-xs font-bold text-[#e11d2e]">
                  STEP {w.step}
                </span>
                <h3 className="mt-2 text-base font-semibold text-[#111214]">
                  {w.title}
                </h3>
                <p className="mt-2 text-sm text-zinc-600 leading-relaxed">
                  {w.body}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
