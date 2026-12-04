import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { AdminDashboard } from "@/components/admin-dashboard";
import { getRepository } from "@/lib/repositories";
import { getAuthenticatedAdmin } from "@/lib/security/admin-auth";

export const metadata: Metadata = {
  title: "Admin Console",
  description:
    "Protected ROADWATCH moderation, AI audit, duplicate resolution, and repair verification workspace.",
};

async function AdminGate() {
  await connection();
  const admin = await getAuthenticatedAdmin();
  if (!admin) {
    redirect("/admin/login");
  }

  const repo = getRepository();
  const [stats, list, logs] = await Promise.all([
    repo.getPublicPlatformStats(),
    repo.listPublicIncidents({
      page: 1,
      limit: 60,
      includeAllVisibilities: true,
    }),
    repo.listAuditLogs(40),
  ]);

  return (
    <AdminDashboard
      adminEmail={admin.email}
      initialStats={stats}
      initialIncidents={list.items}
      initialAuditLogs={logs}
    />
  );
}

export default function AdminPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-8">
      <Suspense
        fallback={
          <div className="h-96 rounded-2xl border border-zinc-200 bg-white animate-pulse" />
        }
      >
        <AdminGate />
      </Suspense>
    </div>
  );
}
