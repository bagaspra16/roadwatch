import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireAuthenticatedAdmin } from "@/lib/security/admin-auth";
import { adminRecordAuthorityResponse } from "@/lib/services/incident-service";

const respondSchema = z.object({
  authorityResponseNote: z.string().min(4).max(1000),
  nextIncidentStatus: z
    .enum(["UNDER_REVIEW", "IN_PROGRESS", "REPAIR_CLAIMED"])
    .optional(),
});

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ submissionId: string }> }
) {
  try {
    const admin = await requireAuthenticatedAdmin();
    const { submissionId } = await params;
    const body = await request.json().catch(() => ({}));
    const parsed = respondSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Payload tidak valid." }, { status: 400 });
    }

    const updated = await adminRecordAuthorityResponse({
      submissionId,
      adminId: admin.userId,
      authorityResponseNote: parsed.data.authorityResponseNote,
      nextIncidentStatus: parsed.data.nextIncidentStatus,
    });

    return NextResponse.json({ submission: updated });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED_ADMIN") {
      return NextResponse.json({ error: "Tidak diizinkan." }, { status: 401 });
    }
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed recording authority response.",
      },
      { status: 400 }
    );
  }
}
