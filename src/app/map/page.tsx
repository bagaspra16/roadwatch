import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { PublicMapExplorer } from "@/components/public-map-explorer";
import { getRepository } from "@/lib/repositories";

export const metadata: Metadata = {
  title: "Peta Bahaya Jalan Publik",
  description:
    "Jelajahi laporan kerusakan jalan publik yang terverifikasi, kluster tingkat keparahan, dan status eskalasi di seluruh registri MataJalan.",
};

async function MapDataLoader() {
  await connection();
  const repo = getRepository();
  const [initial, stats] = await Promise.all([
    repo.listPublicIncidents({ page: 1, limit: 24 }),
    repo.getPublicPlatformStats(),
  ]);
  return (
    <PublicMapExplorer
      initialItems={initial.items}
      initialTotal={initial.total}
      stats={stats}
    />
  );
}

export default function MapPage() {
  return (
    <div className="app-shell">
      <Suspense
        fallback={
          <div className="grid flex-1 min-h-0 grid-cols-1 lg:grid-cols-12 gap-3">
            <div className="lg:col-span-8 animate-pulse rounded-3xl border border-white/10 bg-white/[0.04]" />
            <div className="lg:col-span-4 animate-pulse rounded-3xl border border-white/10 bg-white/[0.04]" />
          </div>
        }
      >
        <MapDataLoader />
      </Suspense>
    </div>
  );
}
