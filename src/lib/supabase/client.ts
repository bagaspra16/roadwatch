import { createBrowserClient } from "@supabase/ssr";
import { isSupabasePublicConfigured } from "@/lib/env";

export function createSupabaseBrowserClient() {
  if (!isSupabasePublicConfigured()) {
    return null;
  }
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );
}
