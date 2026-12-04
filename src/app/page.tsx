import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  Camera,
  Map as MapIcon,
  Route,
  Search,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";
import { getRepository } from "@/lib/repositories";

type Feature = {
  href: string;
  title: string;
  copy: string;
  icon: LucideIcon;
  span: string;
  tone: string;
};

const FEATURES: Feature[] = [
  {
    href: "/map",
    title: "Hazard map",
    copy: "Explore verified reports, severity clusters, and live repair status.",
    icon: MapIcon,
    span: "lg:col-span-4",
    tone: "text-[#7dd3a7]",
  },
  {
    href: "/track",
    title: "Track a report",
    copy: "Open your case with the incident ID and private access code.",
    icon: Search,
    span: "lg:col-span-3",
    tone: "text-[#9cc7ff]",
  },
  {
    href: "/admin",
    title: "Admin console",
    copy: "Moderate submissions and run the 30/60/90-day repair audit.",
    icon: ShieldCheck,
    span: "lg:col-span-4",
    tone: "text-[#ffb86b]",
  },
  {
    href: "/how-it-works",
    title: "How it works",
    copy: "See the path from anonymous pin to verified public record.",
    icon: Route,
    span: "lg:col-span-3",
    tone: "text-[#d6b4ff]",
  },
];

async function HomeTelemetry() {
  await connection();

  try {
    const stats = await getRepository().getPublicPlatformStats();
    const format = new Intl.NumberFormat("en-US");
    const items = [
      {
        label: "Active hazards",
        value: stats.activeHazards,
        tone: "text-[#ff9b9e]",
      },
      {
        label: "Escalated",
        value: stats.escalatedToAuthority,
        tone: "text-[#9cc7ff]",
      },
      {
        label: "Verified",
        value: stats.repairsVerified,
        tone: "text-[#7dd3a7]",
      },
    ];

    return (
      <div className="grid grid-cols-3 gap-2">
        {items.map((item) => (
          <div key={item.label} className="min-w-0">
            <p
              className={`display-font text-2xl leading-none tracking-tight sm:text-3xl ${item.tone}`}
            >
              {format.format(item.value)}
            </p>
            <p className="mt-1 truncate font-mono text-[9px] uppercase tracking-[0.16em] text-slate-400">
              {item.label}
            </p>
          </div>
        ))}
      </div>
    );
  } catch {
    return (
      <p className="text-xs leading-relaxed text-slate-400">
        Live counts are reconnecting. The public map and reporting flow remain
        available.
      </p>
    );
  }
}

function TelemetryFallback() {
  return (
    <div className="grid grid-cols-3 gap-2" aria-hidden="true">
      {[0, 1, 2].map((item) => (
        <div key={item}>
          <div className="h-7 w-12 animate-pulse rounded-md bg-white/10" />
          <div className="mt-2 h-2 w-16 animate-pulse rounded-full bg-white/10" />
        </div>
      ))}
    </div>
  );
}

export default function HomePage() {
  return (
    <div className="app-shell">
      <header className="grid shrink-0 gap-4 lg:grid-cols-12 lg:items-end">
        <div className="lg:col-span-8">
          <p className="eyebrow text-[#7dd3a7]">
            Civic road intelligence · anonymous by default
          </p>
          <h1 className="display-font mt-2 max-w-3xl text-balance text-[clamp(2.35rem,5.2vw,4.8rem)] leading-[0.92] tracking-[-0.02em] text-white">
            Every pothole has a{" "}
            <em className="italic text-[#ffb3b5]">paper trail.</em>
          </h1>
        </div>

        <div className="flex flex-col gap-3 lg:col-span-4 lg:items-end">
          <p className="max-w-sm text-sm leading-relaxed text-slate-300 lg:text-right">
            Pin a hazard, follow the escalation, and verify the repair. A public
            record for roads that keep failing.
          </p>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/report"
              className="inline-flex items-center gap-2 rounded-full bg-[#ff5a5f] px-4 py-2 text-sm font-semibold text-white shadow-[0_16px_40px_-18px_rgba(255,90,95,0.9)] transition hover:bg-[#ff6b6f]"
            >
              Report a hazard
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              href="/map"
              className="glass-pill inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium text-white transition hover:bg-white/10"
            >
              Open map
            </Link>
          </div>
        </div>
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12 lg:grid-rows-2">
        <Link
          href="/report"
          className="glass-card group relative flex min-h-[15rem] flex-col justify-between overflow-hidden p-5 transition hover:border-white/25 sm:col-span-2 lg:col-span-5 lg:row-span-2 lg:min-h-0"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-20 -top-20 h-56 w-56 rounded-full bg-[#ff5a5f]/15 blur-3xl transition group-hover:bg-[#ff5a5f]/25"
          />
          <div className="relative">
            <span className="flex h-10 w-10 items-center justify-center rounded-full border border-[#ff8a8d]/25 bg-[#ff5a5f]/15 text-[#ff8a8d]">
              <Camera className="h-4 w-4" aria-hidden="true" />
            </span>
            <p className="mt-5 font-mono text-[10px] uppercase tracking-[0.2em] text-[#ff8a8d]">
              Start here · no account
            </p>
            <h2 className="display-font mt-2 text-3xl leading-none tracking-tight text-white sm:text-4xl">
              Report road damage
            </h2>
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-slate-300">
              Add a photo, pin the location, and get an incident ID plus a
              private access code instantly.
            </p>
          </div>

          <div className="relative mt-6">
            <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] uppercase tracking-[0.18em] text-slate-400">
              <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1">
                Photo
              </span>
              <ArrowRight className="h-3 w-3" aria-hidden="true" />
              <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1">
                Pin
              </span>
              <ArrowRight className="h-3 w-3" aria-hidden="true" />
              <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1">
                Receipt
              </span>
            </div>
            <span className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-white">
              Start an anonymous report
              <ArrowUpRight
                className="h-4 w-4 text-[#ff8a8d] transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                aria-hidden="true"
              />
            </span>
          </div>
        </Link>

        {FEATURES.map((feature) => {
          const Icon = feature.icon;
          return (
            <Link
              key={feature.href}
              href={feature.href}
              className={`glass-card group flex min-h-[9.5rem] flex-col justify-between p-4 transition hover:border-white/25 ${feature.span}`}
            >
              <div className="flex items-start justify-between gap-3">
                <span
                  className={`flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-white/[0.06] ${feature.tone}`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <ArrowUpRight
                  className="h-4 w-4 text-slate-500 transition group-hover:text-white"
                  aria-hidden="true"
                />
              </div>
              <div className="mt-4">
                <h2 className="text-sm font-semibold text-white">
                  {feature.title}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-400">
                  {feature.copy}
                </p>
              </div>
            </Link>
          );
        })}

        <div className="glass-card flex min-h-[9.5rem] flex-col justify-between p-4 sm:col-span-2 lg:col-span-5">
          <div className="flex items-center justify-between gap-3">
            <p className="eyebrow text-[#7dd3a7]">Live registry</p>
            <Activity className="h-4 w-4 text-[#7dd3a7]" aria-hidden="true" />
          </div>
          <div className="mt-4">
            <Suspense fallback={<TelemetryFallback />}>
              <HomeTelemetry />
            </Suspense>
          </div>
          <Link
            href="/map"
            className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 transition hover:text-white"
          >
            Open the public ledger
            <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
          </Link>
        </div>
      </div>

      <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 font-mono text-[9px] uppercase tracking-[0.18em] text-slate-500">
        <span>Anonymous · no account · public record</span>
        <span>Assistive AI triage · 30/60/90-day audit</span>
      </footer>
    </div>
  );
}
