import { createBrowserClient } from "@supabase/ssr";
import {
  getSupabaseAnonKey,
  getSupabaseUrl,
  isSupabasePublicConfigured,
} from "@/lib/env";

export function createSupabaseBrowserClient() {
  if (!isSupabasePublicConfigured()) {
    return null;
  }
  return createBrowserClient(getSupabaseUrl()!, getSupabaseAnonKey()!);
}
