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
      const { error } = await client
        .from("incidents")
        .select("id", { count: "exact", head: true });
      if (error) {
        supabaseDbError = error.message;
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
