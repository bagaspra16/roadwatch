export interface OsmCuratedLocation {
  roadName: string | null;
  municipality: string | null;
  subDistrict: string | null;
  roadClass: string | null;
  displayName: string;
  osmRef: string | null;
}

export interface OsmSearchCandidate {
  displayName: string;
  latitude: number;
  longitude: number;
  roadName: string | null;
  municipality: string | null;
  roadClass: string | null;
}

const OSM_USER_AGENT = "MataJalan-Civic-Platform/1.0 (public-accountability)";

// Short-lived in-memory cache (rounded ~11m grid) to respect Nominatim fair-use limits
const reverseCache = new Map<
  string,
  { expiresAt: number; value: OsmCuratedLocation | null }
>();
const searchCache = new Map<
  string,
  { expiresAt: number; value: OsmSearchCandidate[] }
>();

function parseNominatimAddress(raw: Record<string, unknown>): OsmCuratedLocation {
  const addr = (raw.address as Record<string, unknown> | undefined) ?? {};
  const category = typeof raw.category === "string" ? raw.category : null;
  const type = typeof raw.type === "string" ? raw.type : null;

  const roadName =
    (addr.road as string | undefined) ||
    (addr.pedestrian as string | undefined) ||
    (addr.footway as string | undefined) ||
    (category === "highway" && typeof raw.name === "string" ? raw.name : null) ||
    null;

  const municipality =
    (addr.city_district as string | undefined) ||
    (addr.city as string | undefined) ||
    (addr.town as string | undefined) ||
    (addr.county as string | undefined) ||
    (addr.municipality as string | undefined) ||
    null;

  const subDistrict =
    (addr.suburb as string | undefined) ||
    (addr.village as string | undefined) ||
    (addr.neighbourhood as string | undefined) ||
    null;

  const roadClass = category === "highway" && type ? type : null;
  const osmType = typeof raw.osm_type === "string" ? raw.osm_type : null;
  const osmId = raw.osm_id !== undefined ? String(raw.osm_id) : null;

  return {
    roadName,
    municipality,
    subDistrict,
    roadClass,
    displayName:
      typeof raw.display_name === "string"
        ? raw.display_name
        : [roadName, subDistrict, municipality].filter(Boolean).join(", "),
    osmRef: osmType && osmId ? `${osmType}/${osmId}` : null,
  };
}

export async function reverseGeocodeWithOsm(
  latitude: number,
  longitude: number
): Promise<OsmCuratedLocation | null> {
  const cacheKey = `${latitude.toFixed(4)},${longitude.toFixed(4)}`;
  const cached = reverseCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  try {
    const url = new URL("https://nominatim.openstreetmap.org/reverse");
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("lat", String(latitude));
    url.searchParams.set("lon", String(longitude));
    url.searchParams.set("zoom", "17");
    url.searchParams.set("addressdetails", "1");

    const res = await fetch(url.toString(), {
      signal: AbortSignal.timeout(4500),
      headers: {
        "User-Agent": OSM_USER_AGENT,
        Accept: "application/json",
      },
    });
    if (!res.ok) return null;

    const json = (await res.json()) as Record<string, unknown>;
    if (json.error) return null;

    const curated = parseNominatimAddress(json);
    reverseCache.set(cacheKey, {
      expiresAt: Date.now() + 15 * 60 * 1000,
      value: curated,
    });
    return curated;
  } catch {
    return null;
  }
}

export async function searchLocationsWithOsm(
  query: string
): Promise<OsmSearchCandidate[]> {
  const normalized = query.trim().toLowerCase();
  if (normalized.length < 2) return [];

  const cached = searchCache.get(normalized);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  try {
    const url = new URL("https://nominatim.openstreetmap.org/search");
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("limit", "5");
    url.searchParams.set("addressdetails", "1");
    url.searchParams.set("q", query.trim());

    const res = await fetch(url.toString(), {
      signal: AbortSignal.timeout(4500),
      headers: {
        "User-Agent": OSM_USER_AGENT,
        Accept: "application/json",
      },
    });
    if (!res.ok) return [];

    const rows = (await res.json()) as Array<Record<string, unknown>>;
    const results: OsmSearchCandidate[] = [];

    for (const row of rows) {
      const lat = Number(row.lat);
      const lon = Number(row.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
      const parsed = parseNominatimAddress(row);
      results.push({
        displayName: parsed.displayName,
        latitude: Number(lat.toFixed(6)),
        longitude: Number(lon.toFixed(6)),
        roadName: parsed.roadName,
        municipality: parsed.municipality,
        roadClass: parsed.roadClass,
      });
    }

    searchCache.set(normalized, {
      expiresAt: Date.now() + 10 * 60 * 1000,
      value: results,
    });
    return results;
  } catch {
    return [];
  }
}
