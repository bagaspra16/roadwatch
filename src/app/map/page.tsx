import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Camera } from "lucide-react";
import { PublicMapExplorer } from "@/components/public-map-explorer";
import { getRepository } from "@/lib/repositories";

export const metadata: Metadata = {
  title: "Public Road Hazard Map",
  description:
    "Explore verified public road damage reports, severity clusters, and escalation status across the ROADWATCH registry.",
};

async function MapDataLoader() {
  await connection();
  const repo = getRepository();
  const initial = await repo.listPublicIncidents({ page: 1, limit: 24 });
  return (
    <PublicMapExplorer
      initialItems={initial.items}
      initialTotal={initial.total}
    />
  );
}

export default function MapPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-8">
      <div className="mb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-zinc-500">
            OPENSTREETMAP · MAPLIBRE GL
          </p>
          <h1 className="mt-1 text-3xl sm:text-4xl font-semibold tracking-tight text-[#111214]">
            Public Road Hazard Map
          </h1>
          <p className="mt-1.5 text-sm text-zinc-600">
            Filter citizen-reported defects by severity, damage type, and
            accountability status. ROADWATCH maintains its own registry as the
            primary source of truth.
          </p>
        </div>

        <Link
          href="/report"
          className="inline-flex items-center gap-2 rounded-full bg-[#e11d2e] px-5 py-3 text-sm font-semibold text-white hover:bg-[#be1222] shrink-0"
        >
          <Camera className="h-4 w-4" aria-hidden="true" />
          Report Hazard
        </Link>
      </div>

      <Suspense
        fallback={
          <div className="h-[520px] rounded-2xl border border-zinc-200 bg-white animate-pulse" />
        }
      >
        <MapDataLoader />
      </Suspense>
    </div>
  );
}
