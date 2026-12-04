import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { AdminDashboard } from "@/components/admin-dashboard";
import { getRepository } from "@/lib/repositories";
import { getAuthenticatedAdmin } from "@/lib/security/admin-auth";

export const metadata: Metadata = {
  title: "Konsol Admin",
  description:
    "Ruang kerja moderasi, audit AI, penyelesaian duplikat, dan verifikasi perbaikan MataJalan yang terlindungi.",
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
    <div className="app-shell">
      <Suspense
        fallback={
          <div className="flex-1 min-h-0 animate-pulse rounded-3xl border border-white/10 bg-white/[0.04]" />
        }
      >
        <AdminGate />
      </Suspense>
    </div>
  );
}
