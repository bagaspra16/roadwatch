import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { AdminLoginForm } from "@/components/admin-login-form";
import {
  isLocalAdminPasscodeConfigured,
  isSupabaseConfigured,
} from "@/lib/env";
import { getAuthenticatedAdmin } from "@/lib/security/admin-auth";

export const metadata: Metadata = {
  title: "Admin Sign In",
  description: "Authorized administrator authentication for ROADWATCH.",
};

async function AdminLoginGate() {
  await connection();
  const admin = await getAuthenticatedAdmin();
  if (admin) {
    redirect("/admin");
  }
  return (
    <AdminLoginForm
      supabaseConfigured={isSupabaseConfigured()}
      localPasscodeEnabled={
        !isSupabaseConfigured() && isLocalAdminPasscodeConfigured()
      }
    />
  );
}

export default function AdminLoginPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-12">
      <Suspense
        fallback={
          <div className="mx-auto max-w-md h-80 rounded-2xl border border-zinc-200 bg-white animate-pulse" />
        }
      >
        <AdminLoginGate />
      </Suspense>
    </div>
  );
}
