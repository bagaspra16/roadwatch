import { NextResponse, type NextRequest } from "next/server";
import { getRepository } from "@/lib/repositories";
import { getAuthenticatedAdmin } from "@/lib/security/admin-auth";
import { checkRateLimit, getClientIdentifier } from "@/lib/security/rate-limit";
import {
  getReporterSessionCookieName,
  verifyReporterSession,
} from "@/lib/security/tokens";
import { validateUploadedImageFile } from "@/lib/security/upload";
import { submitRepairVerificationEvidence } from "@/lib/services/incident-service";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ incidentNumber: string }> }
) {
  try {
    const { incidentNumber } = await params;
    const clientId = getClientIdentifier(request.headers);
    const rate = checkRateLimit("verify_repair", clientId, 8, 15 * 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: `Batas laju tercapai. Tunggu ${rate.retryAfterSeconds} detik.` },
        { status: 429 }
      );
    }

    const repo = getRepository();
    const incident = await repo.getIncidentByNumber(incidentNumber);
    if (!incident) {
      return NextResponse.json({ error: "Insiden tidak ditemukan." }, { status: 404 });
    }

    const admin = await getAuthenticatedAdmin();
    const reporterCookie = request.cookies.get(
      getReporterSessionCookieName()
    )?.value;
    const reporterSession = verifyReporterSession(reporterCookie);
    const uploadedByType = admin
      ? "ADMIN"
      : reporterSession?.incidentId === incident.id
        ? "ANONYMOUS_REPORTER"
        : "COMMUNITY";

    const formData = await request.formData();
    const file = formData.get("image");
    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Foto jalan terkini diperlukan untuk perbandingan." },
        { status: 400 }
      );
    }

    const validatedImage = await validateUploadedImageFile(file);
    const notes = formData.get("notes");

    const result = await submitRepairVerificationEvidence({
      incidentNumber,
      image: validatedImage,
      uploadedByType,
      actorId: admin?.userId ?? null,
      notes: typeof notes === "string" ? notes.slice(0, 600) : null,
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed submitting repair verification.",
      },
      { status: 400 }
    );
  }
}
