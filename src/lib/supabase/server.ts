import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import {
  getSupabaseAnonKey,
  getSupabaseServiceKey,
  getSupabaseUrl,
  isSupabaseConfigured,
  isSupabasePublicConfigured,
} from "@/lib/env";

/**
 * Server-only service-role Supabase client.
 * NEVER import this module into any Client Component.
 */
export function createSupabaseServiceClient(): SupabaseClient {
  if (!isSupabaseConfigured()) {
    throw new Error(
      "Supabase service-role environment variables are not configured (requires NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, and SUPABASE_SERVICE_ROLE_KEY)."
    );
  }
  return createClient(getSupabaseUrl()!, getSupabaseServiceKey()!, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

/**
 * SSR Supabase client bound to Next.js cookies for Administrator authentication.
 */
export async function createSupabaseAuthServerClient() {
  if (!isSupabasePublicConfigured()) {
    return null;
  }
  const cookieStore = await cookies();
  return createServerClient(getSupabaseUrl()!, getSupabaseAnonKey()!, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options)
          );
        } catch {
          // Ignore when invoked inside a Server Component render
        }
      },
    },
  });
}
