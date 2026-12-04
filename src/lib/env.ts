export type StorageMode = "supabase" | "local";

export function getSupabaseUrl(): string | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  return url || null;
}

export function getSupabaseAnonKey(): string | null {
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  return key || null;
}

export function getSupabaseServiceKey(): string | null {
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.SUPABASE_SECRET_KEY?.trim();
  return key || null;
}

export function isSupabaseConfigured(): boolean {
  return Boolean(
    getSupabaseUrl() && getSupabaseAnonKey() && getSupabaseServiceKey()
  );
}

export function isSupabasePublicConfigured(): boolean {
  return Boolean(getSupabaseUrl() && getSupabaseAnonKey());
}

export function getSupabaseDiagnostics() {
  const hasUrl = Boolean(getSupabaseUrl());
  const hasAnonKey = Boolean(getSupabaseAnonKey());
  const hasServiceRoleKey = Boolean(getSupabaseServiceKey());
  const missing: string[] = [];
  if (!hasUrl) missing.push("NEXT_PUBLIC_SUPABASE_URL");
  if (!hasAnonKey) missing.push("NEXT_PUBLIC_SUPABASE_ANON_KEY");
  if (!hasServiceRoleKey) missing.push("SUPABASE_SERVICE_ROLE_KEY");

  return {
    hasUrl,
    hasAnonKey,
    hasServiceRoleKey,
    missingEnvVars: missing,
    isVercel: process.env.VERCEL === "1",
  };
}

export function isGroqConfigured(): boolean {
  return Boolean(
    process.env.GROQ_API_KEY?.trim() && process.env.GROQ_VISION_MODEL?.trim()
  );
}

export function getGroqConfig(): { apiKey: string; model: string } | null {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  const model = process.env.GROQ_VISION_MODEL?.trim();
  if (!apiKey || !model) return null;
  return { apiKey, model };
}

export function getStorageMode(): StorageMode {
  const forced = process.env.ROADWATCH_STORAGE_MODE?.trim().toLowerCase();
  if (forced === "supabase") return "supabase";
  if (forced === "local") return "local";
  return isSupabaseConfigured() ? "supabase" : "local";
}

export function getTokenPepper(): string {
  return (
    process.env.ROADWATCH_TOKEN_PEPPER?.trim() ||
    "dev-only-change-in-production-replace-with-32-byte-hex"
  );
}

export function getMapStyleUrl(): string | null {
  const url = process.env.NEXT_PUBLIC_MAP_STYLE_URL?.trim();
  return url || null;
}

export function getAppUrl(): string {
  return process.env.NEXT_PUBLIC_APP_URL?.trim() || "http://localhost:3000";
}

export function isLocalAdminPasscodeConfigured(): boolean {
  return Boolean(process.env.ROADWATCH_LOCAL_ADMIN_PASSCODE?.trim());
}
