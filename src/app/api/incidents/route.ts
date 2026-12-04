import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import {
  DAMAGE_CATEGORIES,
  INCIDENT_STATUSES,
  SEVERITY_LEVELS,
} from "@/lib/domain/types";
import { getRepository } from "@/lib/repositories";
import { checkRateLimit, getClientIdentifier } from "@/lib/security/rate-limit";
import {
  getReporterSessionCookieName,
  hashFingerprint,
  signReporterSession,
} from "@/lib/security/tokens";
import { validateUploadedImageFile } from "@/lib/security/upload";
import { submitAnonymousIncident } from "@/lib/services/incident-service";

const querySchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(250).optional(),
  severity: z.enum(SEVERITY_LEVELS).optional(),
  damageType: z.enum(DAMAGE_CATEGORIES).optional(),
  status: z.enum(INCIDENT_STATUSES).optional(),
  search: z.string().max(120).optional(),
  bbox: z.string().optional(),
});

export async function GET(request: NextRequest) {
  try {
    const sp = request.nextUrl.searchParams;
    const parsed = querySchema.safeParse({
      page: sp.get("page") ?? undefined,
      limit: sp.get("limit") ?? undefined,
      severity: sp.get("severity") || undefined,
      damageType: sp.get("damageType") || undefined,
      status: sp.get("status") || undefined,
      search: sp.get("search") || undefined,
      bbox: sp.get("bbox") || undefined,
    });

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid query parameters.", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    let bbox:
      | { minLng: number; minLat: number; maxLng: number; maxLat: number }
      | undefined;
    if (parsed.data.bbox) {
      const parts = parsed.data.bbox.split(",").map(Number);
      if (parts.length === 4 && parts.every((n) => Number.isFinite(n))) {
        bbox = {
          minLng: parts[0]!,
          minLat: parts[1]!,
          maxLng: parts[2]!,
          maxLat: parts[3]!,
        };
      }
    }

    const repo = getRepository();
    const result = await repo.listPublicIncidents({
      page: parsed.data.page,
      limit: parsed.data.limit,
      severity: parsed.data.severity,
      damageType: parsed.data.damageType,
      status: parsed.data.status,
      search: parsed.data.search,
      bbox,
    });

    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to list incidents.",
      },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const clientId = getClientIdentifier(request.headers);
    const rate = checkRateLimit("create_incident", clientId, 10, 15 * 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: `Rate limit reached. Please wait ${rate.retryAfterSeconds} seconds before submitting another report.`,
        },
        {
          status: 429,
          headers: { "Retry-After": String(rate.retryAfterSeconds) },
        }
      );
    }

    const formData = await request.formData();

    // Spam honeypot field (hidden from assistive tech & visual users)
    const honeypot = formData.get("website");
    if (typeof honeypot === "string" && honeypot.trim().length > 0) {
      return NextResponse.json(
        { error: "Submission rejected." },
        { status: 400 }
      );
    }

    const file = formData.get("image");
    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "A road damage photograph (JPEG, PNG, or WebP) is required." },
        { status: 400 }
      );
    }

    const validatedImage = await validateUploadedImageFile(file);

    const latRaw = Number(formData.get("latitude"));
    const lngRaw = Number(formData.get("longitude"));
    if (!Number.isFinite(latRaw) || !Number.isFinite(lngRaw)) {
      return NextResponse.json(
        { error: "Valid latitude and longitude coordinates are required." },
        { status: 400 }
      );
    }

    const categoryRaw = formData.get("reporterDamageType");
    const reporterDamageType =
      typeof categoryRaw === "string" &&
      (DAMAGE_CATEGORIES as readonly string[]).includes(categoryRaw)
        ? (categoryRaw as (typeof DAMAGE_CATEGORIES)[number])
        : null;

    const strOrNull = (key: string, maxLen: number) => {
      const val = formData.get(key);
      if (typeof val !== "string") return null;
      const trimmed = val.trim().slice(0, maxLen);
      return trimmed.length > 0 ? trimmed : null;
    };

    const result = await submitAnonymousIncident({
      image: validatedImage,
      latitude: latRaw,
      longitude: lngRaw,
      locationDescription: strOrNull("locationDescription", 300),
      roadName: strOrNull("roadName", 160),
      municipality: strOrNull("municipality", 160),
      description: strOrNull("description", 1500),
      reporterDamageType,
      ipHash: hashFingerprint(clientId),
    });

    // Issue short-lived signed HttpOnly reporter session cookie so the submitting
    // citizen can immediately continue to SP4N-LAPOR! preparation on this device.
    const sessionValue = signReporterSession({
      incidentId: result.incident.id,
      incidentNumber: result.incident.incidentNumber,
      exp: Date.now() + 24 * 60 * 60 * 1000,
    });

    const response = NextResponse.json(
      {
        incidentNumber: result.incident.incidentNumber,
        incident: result.incident,
        privateAccessToken: result.privateAccessToken,
        tokenHint: result.tokenHint,
        publicUrl: result.publicUrl,
        autoRejected: result.autoRejected,
        autoDeleteAt: result.autoDeleteAt,
        autoDeleteInSeconds: result.autoDeleteInSeconds,
        rejectionReason: result.rejectionReason,
        aiAssessment: {
          id: result.aiAssessment.id,
          processingStatus: result.aiAssessment.processingStatus,
          modelIdentifier: result.aiAssessment.modelIdentifier,
          damageDetected: result.aiAssessment.damageDetected,
          damageType: result.aiAssessment.damageType,
          severity: result.aiAssessment.severity,
          evidenceQuality: result.aiAssessment.evidenceQuality,
          confidence: result.aiAssessment.confidence,
          observations: result.aiAssessment.observations,
          limitations: result.aiAssessment.limitations,
          needsHumanReview: result.aiAssessment.needsHumanReview,
          recommendedAction: result.aiAssessment.recommendedAction,
          errorCode: result.aiAssessment.errorCode,
          errorMessage: result.aiAssessment.errorMessage,
          assessedAt: result.aiAssessment.assessedAt,
        },
        nearbyDuplicates: result.nearbyDuplicates,
      },
      { status: 201 }
    );

    response.cookies.set(getReporterSessionCookieName(), sessionValue, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 24 * 60 * 60,
    });

    return response;
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to submit incident.";
    const status = message.includes("Unsupported") || message.includes("exceeds") || message.includes("coordinates")
      ? 400
      : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
