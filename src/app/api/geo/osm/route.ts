import { NextResponse, type NextRequest } from "next/server";
import {
  reverseGeocodeWithOsm,
  searchLocationsWithOsm,
} from "@/lib/geo/osm";
import { isValidCoordinates, recommendRoadAuthority } from "@/lib/geo/spatial";

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const q = sp.get("q");
  const latParam = sp.get("lat");
  const lngParam = sp.get("lng");

  if (q && q.trim().length >= 2) {
    const results = await searchLocationsWithOsm(q);
    return NextResponse.json({ results });
  }

  if (latParam !== null && lngParam !== null) {
    const lat = Number(latParam);
    const lng = Number(lngParam);
    if (!isValidCoordinates(lat, lng)) {
      return NextResponse.json(
        { error: "Parameter kueri lat dan lng yang valid diperlukan." },
        { status: 400 }
      );
    }

    const curated = await reverseGeocodeWithOsm(lat, lng);
    const authority = recommendRoadAuthority({
      roadName: curated?.roadName,
      municipality: curated?.municipality,
      locationDescription: curated?.subDistrict,
      roadClass: curated?.roadClass,
    });

    return NextResponse.json({
      curated,
      authority,
    });
  }

  return NextResponse.json(
    { error: "Sediakan q=<pencarian> atau lat=<lat>&lng=<lng>." },
    { status: 400 }
  );
}
