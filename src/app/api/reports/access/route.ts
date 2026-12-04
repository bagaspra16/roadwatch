import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getRepository } from "@/lib/repositories";
import { checkRateLimit, getClientIdentifier } from "@/lib/security/rate-limit";
import {
  getReporterSessionCookieName,
  signReporterSession,
  verifyReporterSession,
} from "@/lib/security/tokens";
import { verifyAnonymousReportAccess } from "@/lib/services/incident-service";

const accessSchema = z.object({
  incidentNumber: z.string().min(6).max(40),
  accessToken: z.string().min(10).max(80),
});

export async function GET(request: NextRequest) {
  const cookieVal = request.cookies.get(getReporterSessionCookieName())?.value;
  const session = verifyReporterSession(cookieVal);
  if (!session) {
    return NextResponse.json({ unlocked: false }, { status: 200 });
  }

  const repo = getRepository();
  const bundle = await repo.getIncidentDetailBundle(session.incidentId);
  if (!bundle) {
    return NextResponse.json({ unlocked: false }, { status: 200 });
  }

  return NextResponse.json({ unlocked: true, bundle });
}

export async function POST(request: NextRequest) {
  try {
    const clientId = getClientIdentifier(request.headers);
    const rate = checkRateLimit("access_attempt", clientId, 12, 15 * 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: `Terlalu banyak percobaan verifikasi akses. Tunggu ${rate.retryAfterSeconds} detik.`,
        },
        {
          status: 429,
          headers: { "Retry-After": String(rate.retryAfterSeconds) },
        }
      );
    }

    const body = await request.json().catch(() => ({}));
    const parsed = accessSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Masukkan ID Insiden dan Kode Akses Privat yang valid." },
        { status: 400 }
      );
    }

    const { incident, bundle } = await verifyAnonymousReportAccess({
      incidentNumber: parsed.data.incidentNumber,
      accessToken: parsed.data.accessToken,
    });

    const sessionValue = signReporterSession({
      incidentId: incident.id,
      incidentNumber: incident.incidentNumber,
      exp: Date.now() + 24 * 60 * 60 * 1000,
    });

    const response = NextResponse.json({ unlocked: true, bundle });
    response.cookies.set(getReporterSessionCookieName(), sessionValue, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 24 * 60 * 60,
    });
    return response;
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Invalid Incident ID or access code.",
      },
      { status: 401 }
    );
  }
}

export async function DELETE() {
  const response = NextResponse.json({ unlocked: false });
  response.cookies.delete(getReporterSessionCookieName());
  return response;
}
