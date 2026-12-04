import { NextResponse } from "next/server";
import { purgeExpiredRejectedIncidents } from "@/lib/services/incident-service";

export async function POST() {
  try {
    const purgedCount = await purgeExpiredRejectedIncidents();
    return NextResponse.json({ ok: true, purgedCount });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "Failed purging expired rejected incidents.",
      },
      { status: 500 }
    );
  }
}
