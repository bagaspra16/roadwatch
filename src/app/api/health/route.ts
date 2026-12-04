import { NextResponse } from "next/server";
import {
  getMapStyleUrl,
  getStorageMode,
  getSupabaseDiagnostics,
  isGroqConfigured,
  isLocalAdminPasscodeConfigured,
  isSupabaseConfigured,
} from "@/lib/env";
import { getRepository } from "@/lib/repositories";
import { createSupabaseServiceClient } from "@/lib/supabase/server";

export async function GET() {
  const storageMode = getStorageMode();
  const supabaseConfigured = isSupabaseConfigured();
  const supabaseDiag = getSupabaseDiagnostics();

  let supabaseDbReachable = false;
  let supabaseDbError: string | null = null;

  if (supabaseConfigured) {
    try {
      const client = createSupabaseServiceClient();
      const [{ error, status }, { data: buckets, error: bucketError }] =
        await Promise.all([
          client.from("incidents").select("id").limit(1),
          client.storage.listBuckets(),
        ]);

      if (error || status >= 400) {
        supabaseDbError =
          error?.message || `Supabase REST returned HTTP ${status}.`;
      } else if (bucketError) {
        supabaseDbError = `Storage error: ${bucketError.message}`;
      } else if (
        !(buckets ?? []).some((b) => b.id === "incident-evidence")
      ) {
        supabaseDbError =
          "Tables exist, but storage bucket 'incident-evidence' is missing. Run migration 0004 / setup_all_in_one.sql.";
      } else {
        supabaseDbReachable = true;
      }
    } catch (err) {
      supabaseDbError =
        err instanceof Error ? err.message : "Failed connecting to Supabase.";
    }
  } else {
    supabaseDbError = `Missing environment variables: ${supabaseDiag.missingEnvVars.join(", ")}`;
  }

  try {
    const repo = getRepository();
    const stats = await repo.getPublicPlatformStats();
    return NextResponse.json({
      ok: true,
      storageMode,
      supabaseConfigured,
      supabaseDbReachable,
      supabaseDbError,
      supabaseDiagnostics: supabaseDiag,
      groqConfigured: isGroqConfigured(),
      mapStyleConfigured: Boolean(getMapStyleUrl()),
      localAdminPasscodeEnabled: isLocalAdminPasscodeConfigured(),
      stats,
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        storageMode,
        supabaseConfigured,
        supabaseDbReachable,
        supabaseDbError,
        supabaseDiagnostics: supabaseDiag,
        error: err instanceof Error ? err.message : "Health check failed.",
      },
      { status: 500 }
    );
  }
}
