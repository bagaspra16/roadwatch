import { cookies } from "next/headers";
import {
  isLocalAdminPasscodeConfigured,
  isSupabaseConfigured,
} from "@/lib/env";
import {
  createSupabaseAuthServerClient,
  createSupabaseServiceClient,
} from "@/lib/supabase/server";
import { verifyLocalAdminSession } from "./tokens";

export const LOCAL_ADMIN_COOKIE_NAME = "roadwatch_local_admin";

export interface AdminPrincipal {
  userId: string;
  email: string;
  role: "ADMIN" | "MODERATOR";
  authProvider: "supabase" | "local_passcode";
}

export async function getAuthenticatedAdmin(): Promise<AdminPrincipal | null> {
  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseAuthServerClient();
    if (!supabase) return null;

    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();
    if (error || !user) return null;

    const serviceClient = createSupabaseServiceClient();
    const { data: adminRow } = await serviceClient
      .from("admin_users")
      .select("user_id, email, role")
      .eq("user_id", user.id)
      .maybeSingle();

    if (!adminRow) return null;

    return {
      userId: String(adminRow.user_id),
      email: String(adminRow.email),
      role: (adminRow.role as "ADMIN" | "MODERATOR") ?? "ADMIN",
      authProvider: "supabase",
    };
  }

  // Only active when Supabase is NOT configured AND ROADWATCH_LOCAL_ADMIN_PASSCODE is explicitly set
  if (isLocalAdminPasscodeConfigured()) {
    const cookieStore = await cookies();
    const token = cookieStore.get(LOCAL_ADMIN_COOKIE_NAME)?.value;
    if (verifyLocalAdminSession(token)) {
      return {
        userId: "00000000-0000-0000-0000-000000000001",
        email: "local-admin@roadwatch.local",
        role: "ADMIN",
        authProvider: "local_passcode",
      };
    }
  }

  return null;
}

export async function requireAuthenticatedAdmin(): Promise<AdminPrincipal> {
  const admin = await getAuthenticatedAdmin();
  if (!admin) {
    throw new Error("UNAUTHORIZED_ADMIN");
  }
  return admin;
}
