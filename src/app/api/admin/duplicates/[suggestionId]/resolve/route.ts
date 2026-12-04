import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireAuthenticatedAdmin } from "@/lib/security/admin-auth";
import { adminResolveDuplicate } from "@/lib/services/incident-service";

const resolveSchema = z.object({
  resolutionStatus: z.enum(["CONFIRMED_DUPLICATE", "DISMISSED"]),
});

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ suggestionId: string }> }
) {
  try {
    const admin = await requireAuthenticatedAdmin();
    const { suggestionId } = await params;
    const body = await request.json().catch(() => ({}));
    const parsed = resolveSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Payload tidak valid." }, { status: 400 });
    }

    const resolved = await adminResolveDuplicate({
      suggestionId,
      resolutionStatus: parsed.data.resolutionStatus,
      adminId: admin.userId,
    });

    return NextResponse.json({ suggestion: resolved });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED_ADMIN") {
      return NextResponse.json({ error: "Tidak diizinkan." }, { status: 401 });
    }
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed resolving duplicate suggestion.",
      },
      { status: 400 }
    );
  }
}
