import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import {
  isLocalAdminPasscodeConfigured,
  isSupabaseConfigured,
} from "@/lib/env";
import {
  getAuthenticatedAdmin,
  LOCAL_ADMIN_COOKIE_NAME,
} from "@/lib/security/admin-auth";
import { checkRateLimit, getClientIdentifier } from "@/lib/security/rate-limit";
import { signLocalAdminSession } from "@/lib/security/tokens";
import {
  createSupabaseAuthServerClient,
  createSupabaseServiceClient,
} from "@/lib/supabase/server";

const loginSchema = z.object({
  email: z.string().email().optional(),
  password: z.string().min(1),
});

export async function GET() {
  const admin = await getAuthenticatedAdmin();
  return NextResponse.json({
    authenticated: Boolean(admin),
    admin,
    supabaseConfigured: isSupabaseConfigured(),
    localPasscodeEnabled:
      !isSupabaseConfigured() && isLocalAdminPasscodeConfigured(),
  });
}

export async function POST(request: NextRequest) {
  try {
    const clientId = getClientIdentifier(request.headers);
    const rate = checkRateLimit("admin_login", clientId, 10, 15 * 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: `Too many login attempts. Wait ${rate.retryAfterSeconds}s.` },
        { status: 429 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Valid credentials are required." },
        { status: 400 }
      );
    }

    if (isSupabaseConfigured()) {
      if (!parsed.data.email) {
        return NextResponse.json(
          { error: "Administrator email and password are required." },
          { status: 400 }
        );
      }
      const supabase = await createSupabaseAuthServerClient();
      if (!supabase) {
        return NextResponse.json(
          { error: "Supabase Auth client unavailable." },
          { status: 500 }
        );
      }

      const { data, error } = await supabase.auth.signInWithPassword({
        email: parsed.data.email,
        password: parsed.data.password,
      });

      if (error || !data.user) {
        return NextResponse.json(
          { error: "Invalid administrator email or password." },
          { status: 401 }
        );
      }

      const service = createSupabaseServiceClient();
      const { data: adminRow } = await service
        .from("admin_users")
        .select("user_id, email, role")
        .eq("user_id", data.user.id)
        .maybeSingle();

      if (!adminRow) {
        await supabase.auth.signOut();
        return NextResponse.json(
          {
            error:
              "Signed-in account is not registered in the ROADWATCH admin_users table.",
          },
          { status: 403 }
        );
      }

      return NextResponse.json({
        authenticated: true,
        admin: {
          userId: adminRow.user_id,
          email: adminRow.email,
          role: adminRow.role,
          authProvider: "supabase",
        },
      });
    }

    if (!isLocalAdminPasscodeConfigured()) {
      return NextResponse.json(
        {
          error:
            "Supabase Auth is not configured and ROADWATCH_LOCAL_ADMIN_PASSCODE is not set. Configure Supabase Auth or set ROADWATCH_LOCAL_ADMIN_PASSCODE in .env.local.",
        },
        { status: 503 }
      );
    }

    const expected = process.env.ROADWATCH_LOCAL_ADMIN_PASSCODE?.trim() ?? "";
    if (parsed.data.password !== expected) {
      return NextResponse.json(
        { error: "Invalid local administrator passcode." },
        { status: 401 }
      );
    }

    const exp = Date.now() + 12 * 60 * 60 * 1000;
    const response = NextResponse.json({
      authenticated: true,
      admin: {
        userId: "00000000-0000-0000-0000-000000000001",
        email: "local-admin@roadwatch.local",
        role: "ADMIN",
        authProvider: "local_passcode",
      },
    });
    response.cookies.set(LOCAL_ADMIN_COOKIE_NAME, signLocalAdminSession(exp), {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 12 * 60 * 60,
    });
    return response;
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Authentication failed." },
      { status: 500 }
    );
  }
}

export async function DELETE() {
  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseAuthServerClient();
    await supabase?.auth.signOut();
  }
  const response = NextResponse.json({ authenticated: false });
  response.cookies.delete(LOCAL_ADMIN_COOKIE_NAME);
  return response;
}
