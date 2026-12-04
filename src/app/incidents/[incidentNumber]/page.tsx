import { Suspense } from "react";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { IncidentWorkspace } from "@/components/incident-workspace";
import { getRepository } from "@/lib/repositories";
import { getAuthenticatedAdmin } from "@/lib/security/admin-auth";
import {
  getReporterSessionCookieName,
  verifyReporterSession,
} from "@/lib/security/tokens";

export const metadata: Metadata = {
  title: "Incident Record",
  description:
    "Public road hazard record, evidence gallery, AI assessment, SP4N-LAPOR! escalation, and 30/60/90-day monitoring.",
};

async function IncidentDetailLoader({
  params,
}: {
  params: Promise<{ incidentNumber: string }>;
}) {
  await connection();
  const { incidentNumber } = await params;
  const repo = getRepository();
  const incident = await repo.getIncidentByNumber(incidentNumber);
  if (!incident) notFound();

  const admin = await getAuthenticatedAdmin();
  if (incident.visibility !== "PUBLIC" && !admin) {
    notFound();
  }

  const bundle = await repo.getIncidentDetailBundle(incident.id, {
    includePrivateFields: false,
  });
  if (!bundle) notFound();

  const cookieStore = await cookies();
  const session = verifyReporterSession(
    cookieStore.get(getReporterSessionCookieName())?.value
  );
  const canEditAsReporter =
    Boolean(admin) || session?.incidentId === incident.id;

  return (
    <IncidentWorkspace
      initialBundle={bundle}
      canEditAsReporter={canEditAsReporter}
    />
  );
}

export default function IncidentDetailPage({
  params,
}: {
  params: Promise<{ incidentNumber: string }>;
}) {
  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-8">
      <Suspense
        fallback={
          <div className="h-96 rounded-2xl border border-zinc-200 bg-white animate-pulse" />
        }
      >
        <IncidentDetailLoader params={params} />
      </Suspense>
    </div>
  );
}
