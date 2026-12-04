import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { VERIFICATION_OUTCOMES } from "@/lib/domain/types";
import { requireAuthenticatedAdmin } from "@/lib/security/admin-auth";
import { adminReviewRepairVerification } from "@/lib/services/incident-service";

const reviewSchema = z.object({
  humanDecision: z.enum([
    "ACCEPTED",
    "OVERRIDDEN",
    "MORE_PHOTOS_REQUESTED",
    "REJECTED",
  ]),
  finalOutcome: z.enum(VERIFICATION_OUTCOMES),
  overrideReason: z.string().max(600).nullable().optional(),
});

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ verificationId: string }> }
) {
  try {
    const admin = await requireAuthenticatedAdmin();
    const { verificationId } = await params;
    const body = await request.json().catch(() => ({}));
    const parsed = reviewSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Payload tinjauan tidak valid." },
        { status: 400 }
      );
    }

    const result = await adminReviewRepairVerification({
      verificationId,
      humanDecision: parsed.data.humanDecision,
      finalOutcome: parsed.data.finalOutcome,
      overrideReason: parsed.data.overrideReason,
      reviewerId: admin.userId,
    });

    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED_ADMIN") {
      return NextResponse.json({ error: "Tidak diizinkan." }, { status: 401 });
    }
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed reviewing repair verification.",
      },
      { status: 400 }
    );
  }
}
