import { NextResponse, type NextRequest } from "next/server";
import { getRepository } from "@/lib/repositories";
import { getAuthenticatedAdmin } from "@/lib/security/admin-auth";
import {
  getReporterSessionCookieName,
  verifyReporterSession,
} from "@/lib/security/tokens";
import { validateUploadedImageFile } from "@/lib/security/upload";
import { recordOfficialSubmissionReference } from "@/lib/services/incident-service";

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ submissionId: string }> }
) {
  try {
    const { submissionId } = await params;
    const repo = getRepository();
    const existing = await repo.getOfficialSubmissionById(submissionId);
    if (!existing) {
      return NextResponse.json(
        { error: "Pengiriman resmi tidak ditemukan." },
        { status: 404 }
      );
    }

    const admin = await getAuthenticatedAdmin();
    const reporterCookie = request.cookies.get(
      getReporterSessionCookieName()
    )?.value;
    const reporterSession = verifyReporterSession(reporterCookie);
    const isOwner = reporterSession?.incidentId === existing.incidentId;

    if (!admin && !isOwner) {
      return NextResponse.json(
        {
          error:
            "Unlock this report using your Incident ID and private access code on the Track page (or sign in as Admin) to record an official SP4N-LAPOR! ticket reference.",
        },
        { status: 403 }
      );
    }

    const formData = await request.formData();
    const ticket = formData.get("externalTicketNumber");
    const submittedAt = formData.get("submittedAt");
    const maybeFile = formData.get("evidence");

    const evidenceImage =
      maybeFile instanceof File && maybeFile.size > 0
        ? await validateUploadedImageFile(maybeFile)
        : null;

    const updated = await recordOfficialSubmissionReference({
      submissionId,
      externalTicketNumber:
        typeof ticket === "string" ? ticket.slice(0, 100) : null,
      submittedAt:
        typeof submittedAt === "string" && submittedAt.trim()
          ? submittedAt.trim()
          : null,
      evidenceImage,
      actorType: admin ? "ADMIN" : "ANONYMOUS_REPORTER",
      actorId: admin?.userId ?? null,
    });

    return NextResponse.json({ submission: updated });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed updating official submission.",
      },
      { status: 400 }
    );
  }
}
