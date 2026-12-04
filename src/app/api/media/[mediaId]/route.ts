import { NextResponse, type NextRequest } from "next/server";
import { getRepository } from "@/lib/repositories";
import { getAuthenticatedAdmin } from "@/lib/security/admin-auth";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ mediaId: string }> }
) {
  try {
    const { mediaId } = await params;
    const repo = getRepository();
    const media = await repo.getMediaById(mediaId);
    if (!media) {
      return NextResponse.json({ error: "Media tidak ditemukan." }, { status: 404 });
    }

    const incident = await repo.getIncidentById(media.incidentId);
    if (!incident) {
      return NextResponse.json({ error: "Media tidak ditemukan." }, { status: 404 });
    }

    if (incident.visibility !== "PUBLIC") {
      const admin = await getAuthenticatedAdmin();
      if (!admin) {
        return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
      }
    }

    const file = await repo.readEvidenceBytes(media.storagePath);
    if (!file) {
      return NextResponse.json(
        { error: "Data biner media tidak tersedia." },
        { status: 404 }
      );
    }

    return new NextResponse(new Uint8Array(file.buffer), {
      status: 200,
      headers: {
        "Content-Type": media.mimeType,
        "Content-Length": String(file.buffer.length),
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Gagal mengambil media." },
      { status: 500 }
    );
  }
}
