import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import {
  DAMAGE_CATEGORIES,
  INCIDENT_STATUSES,
  INCIDENT_VISIBILITIES,
  SEVERITY_LEVELS,
} from "@/lib/domain/types";
import { getRepository } from "@/lib/repositories";
import { requireAuthenticatedAdmin } from "@/lib/security/admin-auth";
import { adminModerateIncident } from "@/lib/services/incident-service";

const moderateSchema = z.object({
  status: z.enum(INCIDENT_STATUSES).optional(),
  damageType: z.enum(DAMAGE_CATEGORIES).optional(),
  severity: z.enum(SEVERITY_LEVELS).optional(),
  visibility: z.enum(INCIDENT_VISIBILITIES).optional(),
  locationDescription: z.string().max(300).nullable().optional(),
  roadName: z.string().max(160).nullable().optional(),
  municipality: z.string().max(160).nullable().optional(),
  overrideAssessmentId: z.string().uuid().optional(),
  reason: z.string().min(4).max(500),
});

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ incidentId: string }> }
) {
  try {
    await requireAuthenticatedAdmin();
    const { incidentId } = await params;
    const repo = getRepository();
    const bundle = await repo.getIncidentDetailBundle(incidentId, {
      includePrivateFields: true,
    });
    if (!bundle) {
      return NextResponse.json({ error: "Insiden tidak ditemukan." }, { status: 404 });
    }
    return NextResponse.json(bundle);
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED_ADMIN") {
      return NextResponse.json({ error: "Tidak diizinkan." }, { status: 401 });
    }
    return NextResponse.json(
      { error: "Gagal memuat detail insiden admin." },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ incidentId: string }> }
) {
  try {
    const admin = await requireAuthenticatedAdmin();
    const { incidentId } = await params;
    const body = await request.json().catch(() => ({}));
    const parsed = moderateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Payload moderasi tidak valid.", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const updated = await adminModerateIncident({
      incidentId,
      adminId: admin.userId,
      ...parsed.data,
    });

    return NextResponse.json({ incident: updated });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED_ADMIN") {
      return NextResponse.json({ error: "Tidak diizinkan." }, { status: 401 });
    }
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed moderating incident.",
      },
      { status: 400 }
    );
  }
}
