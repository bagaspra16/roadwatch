import { Suspense } from "react";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { TrackPortal } from "@/components/track-portal";
import { getRepository } from "@/lib/repositories";
import {
  getReporterSessionCookieName,
  verifyReporterSession,
} from "@/lib/security/tokens";

export const metadata: Metadata = {
  title: "Track Report",
  description:
    "Access your anonymous ROADWATCH report using your Incident ID and Private Access Code.",
};

async function TrackLoader({
  searchParams,
}: {
  searchParams: Promise<{ incident?: string }>;
}) {
  await connection();
  const sp = await searchParams;
  const cookieStore = await cookies();
  const session = verifyReporterSession(
    cookieStore.get(getReporterSessionCookieName())?.value
  );

  let initialBundle = null;
  if (session) {
    const repo = getRepository();
    initialBundle = await repo.getIncidentDetailBundle(session.incidentId);
  }

  return (
    <TrackPortal
      initialUnlockedBundle={initialBundle}
      prefillIncidentNumber={sp.incident ?? ""}
    />
  );
}

export default function TrackPage({
  searchParams,
}: {
  searchParams: Promise<{ incident?: string }>;
}) {
  return (
    <div className="app-shell">
      <Suspense
        fallback={
          <div className="m-auto h-72 w-full max-w-xl animate-pulse rounded-3xl border border-white/10 bg-white/[0.04]" />
        }
      >
        <TrackLoader searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
