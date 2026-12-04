import crypto from "crypto";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { isLocalAdminPasscodeConfigured } from "@/lib/env";
import {
  getAuthenticatedAdmin,
  LOCAL_ADMIN_COOKIE_NAME,
} from "@/lib/security/admin-auth";
import { checkRateLimit, getClientIdentifier } from "@/lib/security/rate-limit";
import { signLocalAdminSession } from "@/lib/security/tokens";

const loginSchema = z
  .object({
    passcode: z.string().min(1).optional(),
    password: z.string().min(1).optional(),
  })
  .refine((data) => Boolean((data.passcode ?? data.password)?.trim()), {
    message: "Sandi administrator diperlukan.",
  });

function timingSafePasscodeMatch(input: string, expected: string): boolean {
  const inputHash = crypto.createHash("sha256").update(input, "utf8").digest();
  const expectedHash = crypto
    .createHash("sha256")
    .update(expected, "utf8")
    .digest();
  return crypto.timingSafeEqual(inputHash, expectedHash);
}

export async function GET() {
  const admin = await getAuthenticatedAdmin();
  return NextResponse.json({
    authenticated: Boolean(admin),
    admin,
    passcodeConfigured: isLocalAdminPasscodeConfigured(),
  });
}

export async function POST(request: NextRequest) {
  try {
    const clientId = getClientIdentifier(request.headers);
    const rate = checkRateLimit("admin_login", clientId, 10, 15 * 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: `Terlalu banyak percobaan masuk. Tunggu ${rate.retryAfterSeconds} detik.` },
        { status: 429 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Sandi administrator diperlukan." },
        { status: 400 }
      );
    }

    if (!isLocalAdminPasscodeConfigured()) {
      return NextResponse.json(
        {
          error:
            "Sandi administrator belum dikonfigurasi. Atur ROADWATCH_LOCAL_ADMIN_PASSCODE di .env.local.",
        },
        { status: 503 }
      );
    }

    const submitted = (parsed.data.passcode ?? parsed.data.password ?? "").trim();
    const expected = process.env.ROADWATCH_LOCAL_ADMIN_PASSCODE?.trim() ?? "";

    if (!timingSafePasscodeMatch(submitted, expected)) {
      return NextResponse.json(
        { error: "Sandi administrator tidak valid." },
        { status: 401 }
      );
    }

    const exp = Date.now() + 12 * 60 * 60 * 1000;
    const response = NextResponse.json({
      authenticated: true,
      admin: {
        userId: "00000000-0000-0000-0000-000000000001",
        email: "admin@matajalan.local",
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
      { error: err instanceof Error ? err.message : "Autentikasi gagal." },
      { status: 500 }
    );
  }
}

export async function DELETE() {
  const response = NextResponse.json({ authenticated: false });
  response.cookies.delete(LOCAL_ADMIN_COOKIE_NAME);
  return response;
}
