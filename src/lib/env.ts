export type StorageMode = "supabase" | "local";

export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY &&
      process.env.SUPABASE_SERVICE_ROLE_KEY
  );
}

export function isSupabasePublicConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );
}

export function isGroqConfigured(): boolean {
  return Boolean(process.env.GROQ_API_KEY && process.env.GROQ_VISION_MODEL);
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
