import { cookies } from "next/headers";
import { isLocalAdminPasscodeConfigured } from "@/lib/env";
import { verifyLocalAdminSession } from "./tokens";

export const LOCAL_ADMIN_COOKIE_NAME = "roadwatch_local_admin";

export interface AdminPrincipal {
  userId: string;
  email: string;
  role: "ADMIN" | "MODERATOR";
  authProvider: "local_passcode";
}

export async function getAuthenticatedAdmin(): Promise<AdminPrincipal | null> {
  if (!isLocalAdminPasscodeConfigured()) {
    return null;
  }

  const cookieStore = await cookies();
  const token = cookieStore.get(LOCAL_ADMIN_COOKIE_NAME)?.value;
  if (verifyLocalAdminSession(token)) {
    return {
      userId: "00000000-0000-0000-0000-000000000001",
      email: "admin@roadwatch.local",
      role: "ADMIN",
      authProvider: "local_passcode",
    };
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
