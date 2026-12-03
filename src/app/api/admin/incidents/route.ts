import { NextResponse, type NextRequest } from "next/server";
import {
  DAMAGE_CATEGORIES,
  INCIDENT_STATUSES,
  SEVERITY_LEVELS,
} from "@/lib/domain/types";
import { getRepository } from "@/lib/repositories";
import { requireAuthenticatedAdmin } from "@/lib/security/admin-auth";

export async function GET(request: NextRequest) {
  try {
    await requireAuthenticatedAdmin();
    const sp = request.nextUrl.searchParams;
    const severity = sp.get("severity") || undefined;
    const damageType = sp.get("damageType") || undefined;
    const status = sp.get("status") || undefined;
    const search = sp.get("search") || undefined;
    const page = Number(sp.get("page") || 1);
    const limit = Number(sp.get("limit") || 50);

    const repo = getRepository();
    const result = await repo.listPublicIncidents({
      page: Number.isFinite(page) ? page : 1,
      limit: Number.isFinite(limit) ? limit : 50,
      severity: (SEVERITY_LEVELS as readonly string[]).includes(severity ?? "")
        ? (severity as (typeof SEVERITY_LEVELS)[number])
        : undefined,
      damageType: (DAMAGE_CATEGORIES as readonly string[]).includes(
        damageType ?? ""
      )
        ? (damageType as (typeof DAMAGE_CATEGORIES)[number])
        : undefined,
      status: (INCIDENT_STATUSES as readonly string[]).includes(status ?? "")
        ? (status as (typeof INCIDENT_STATUSES)[number])
        : undefined,
      search,
      includeAllVisibilities: true,
    });

    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED_ADMIN") {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }
    return NextResponse.json(
      { error: "Failed loading admin incidents." },
      { status: 500 }
    );
  }
}
