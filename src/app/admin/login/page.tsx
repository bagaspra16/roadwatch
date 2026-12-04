import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { AdminLoginForm } from "@/components/admin-login-form";
import { isLocalAdminPasscodeConfigured } from "@/lib/env";
import { getAuthenticatedAdmin } from "@/lib/security/admin-auth";

export const metadata: Metadata = {
  title: "Admin Sign In",
  description: "Passcode authentication for authorized ROADWATCH administrators.",
};

async function AdminLoginGate() {
  await connection();
  const admin = await getAuthenticatedAdmin();
  if (admin) {
    redirect("/admin");
  }
  return (
    <AdminLoginForm passcodeConfigured={isLocalAdminPasscodeConfigured()} />
  );
}

export default function AdminLoginPage() {
  return (
    <div className="app-shell items-center justify-center">
      <Suspense
        fallback={
          <div className="mx-auto h-72 w-full max-w-md animate-pulse rounded-3xl border border-white/10 bg-white/[0.04]" />
        }
      >
        <AdminLoginGate />
      </Suspense>
    </div>
  );
}
