import { NextResponse, type NextRequest } from "next/server";
import { getRepository } from "@/lib/repositories";
import { requireAuthenticatedAdmin } from "@/lib/security/admin-auth";

export async function GET(request: NextRequest) {
  try {
    await requireAuthenticatedAdmin();
    const limitParam = Number(request.nextUrl.searchParams.get("limit") || 60);
    const limit = Number.isFinite(limitParam)
      ? Math.min(200, Math.max(1, limitParam))
      : 60;
    const repo = getRepository();
    const logs = await repo.listAuditLogs(limit);
    return NextResponse.json({ logs });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED_ADMIN") {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }
    return NextResponse.json(
      { error: "Failed loading audit logs." },
      { status: 500 }
    );
  }
}
