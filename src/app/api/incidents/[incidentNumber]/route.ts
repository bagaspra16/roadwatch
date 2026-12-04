import { NextResponse, type NextRequest } from "next/server";
import { getRepository } from "@/lib/repositories";
import { getAuthenticatedAdmin } from "@/lib/security/admin-auth";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ incidentNumber: string }> }
) {
  try {
    const { incidentNumber } = await params;
    const repo = getRepository();
    const incident = await repo.getIncidentByNumber(incidentNumber);
    if (!incident) {
      return NextResponse.json(
        { error: "Insiden tidak ditemukan." },
        { status: 404 }
      );
    }

    if (incident.visibility !== "PUBLIC") {
      const admin = await getAuthenticatedAdmin();
      if (!admin) {
        return NextResponse.json(
          { error: "Insiden tidak ditemukan." },
          { status: 404 }
        );
      }
    }

    const bundle = await repo.getIncidentDetailBundle(incident.id, {
      includePrivateFields: false,
    });

    return NextResponse.json(bundle);
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Gagal memuat insiden.",
      },
      { status: 500 }
    );
  }
}
