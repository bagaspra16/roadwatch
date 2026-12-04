import { NextResponse, type NextRequest } from "next/server";
import { getRepository } from "@/lib/repositories";
import { getAuthenticatedAdmin } from "@/lib/security/admin-auth";
import { checkRateLimit, getClientIdentifier } from "@/lib/security/rate-limit";
import {
  getReporterSessionCookieName,
  verifyReporterSession,
} from "@/lib/security/tokens";
import { validateUploadedImageFile } from "@/lib/security/upload";
import { addEvidenceToIncident } from "@/lib/services/incident-service";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ incidentNumber: string }> }
) {
  try {
    const { incidentNumber } = await params;
    const clientId = getClientIdentifier(request.headers);
    const rate = checkRateLimit("upload_evidence", clientId, 15, 15 * 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: `Batas laju terlampaui. Tunggu ${rate.retryAfterSeconds} detik.` },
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
    const isReporterOwner = reporterSession?.incidentId === incident.id;

    const uploadedByType = admin
      ? "ADMIN"
      : isReporterOwner
        ? "ANONYMOUS_REPORTER"
        : "COMMUNITY";

    const formData = await request.formData();
    const file = formData.get("image");
    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Berkas gambar diperlukan." },
        { status: 400 }
      );
    }

    const validatedImage = await validateUploadedImageFile(file);
    const caption = formData.get("caption");

    const result = await addEvidenceToIncident({
      incidentId: incident.id,
      image: validatedImage,
      stage: "ADDITIONAL",
      uploadedByType,
      caption: typeof caption === "string" ? caption.slice(0, 300) : null,
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Failed uploading evidence.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
