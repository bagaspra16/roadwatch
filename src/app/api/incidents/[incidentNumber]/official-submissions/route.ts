import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { checkRateLimit, getClientIdentifier } from "@/lib/security/rate-limit";
import { prepareOfficialComplaintPackage } from "@/lib/services/incident-service";

const schema = z.object({
  channel: z.enum(["SP4N_LAPOR", "PUPR_DAERAH", "OTHER"]).optional(),
});

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ incidentNumber: string }> }
) {
  try {
    const { incidentNumber } = await params;
    const clientId = getClientIdentifier(request.headers);
    const rate = checkRateLimit(
      "prepare_submission",
      clientId,
      15,
      15 * 60 * 1000
    );
    if (!rate.allowed) {
      return NextResponse.json(
        { error: `Batas laju tercapai. Coba lagi dalam ${rate.retryAfterSeconds} detik.` },
        { status: 429 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Payload pengiriman resmi tidak valid." },
        { status: 400 }
      );
    }

    const submission = await prepareOfficialComplaintPackage({
      incidentNumber,
      channel: parsed.data.channel ?? "SP4N_LAPOR",
    });

    return NextResponse.json({ submission }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed preparing official complaint.",
      },
      { status: 400 }
    );
  }
}
