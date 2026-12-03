import { NextResponse } from "next/server";
import {
  getMapStyleUrl,
  getStorageMode,
  isGroqConfigured,
  isLocalAdminPasscodeConfigured,
  isSupabaseConfigured,
} from "@/lib/env";
import { getRepository } from "@/lib/repositories";

export async function GET() {
  try {
    const repo = getRepository();
    const stats = await repo.getPublicPlatformStats();
    return NextResponse.json({
      ok: true,
      storageMode: getStorageMode(),
      supabaseConfigured: isSupabaseConfigured(),
      groqConfigured: isGroqConfigured(),
      mapStyleConfigured: Boolean(getMapStyleUrl()),
      localAdminPasscodeEnabled: isLocalAdminPasscodeConfigured(),
      stats,
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Health check failed.",
      },
      { status: 500 }
    );
  }
}
