export function isValidCoordinates(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180 &&
    !(lat === 0 && lng === 0)
  );
}

export function haversineDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function buildGoogleMapsLink(lat: number, lng: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${lat.toFixed(6)},${lng.toFixed(6)}`;
}

export function buildOpenStreetMapLink(lat: number, lng: number): string {
  return `https://www.openstreetmap.org/?mlat=${lat.toFixed(6)}&mlon=${lng.toFixed(6)}#map=18/${lat.toFixed(6)}/${lng.toFixed(6)}`;
}

export function computeTextJaccardSimilarity(
  a: string | null | undefined,
  b: string | null | undefined
): number {
  if (!a || !b) return 0;
  const tokenize = (text: string) =>
    new Set(
      text
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, " ")
        .split(/\s+/)
        .filter((w) => w.length >= 3)
    );
  const setA = tokenize(a);
  const setB = tokenize(b);
  if (setA.size === 0 || setB.size === 0) return 0;
  let intersection = 0;
  for (const w of setA) {
    if (setB.has(w)) intersection++;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

export interface AuthorityRecommendation {
  recommendedAuthority: string;
  uncertaintyNote: string;
  channelUrl: string;
}

/**
 * Recommends the likely responsible road authority for SP4N-LAPOR! escalation,
 * explicitly stating jurisdictional uncertainty (municipal vs provincial vs national roads).
 */
export function recommendRoadAuthority(params: {
  roadName?: string | null;
  municipality?: string | null;
  locationDescription?: string | null;
  roadClass?: string | null;
}): AuthorityRecommendation {
  const combined = [
    params.roadName ?? "",
    params.municipality ?? "",
    params.locationDescription ?? "",
  ]
    .join(" ")
    .toLowerCase();

  let recommendedAuthority =
    "Dinas Pekerjaan Umum dan Penataan Ruang (PUPR) Pemerintah Daerah setempat";
  if (
    params.roadClass === "motorway" ||
    combined.includes("tol")
  ) {
    recommendedAuthority =
      "Badan Pengatur Jalan Tol (BPJT) / Operator Jalan Tol terkait via SP4N-LAPOR!";
  } else if (
    params.roadClass === "trunk" ||
    combined.includes("nasional") ||
    combined.includes("arteri") ||
    combined.includes("lintas") ||
    combined.includes("pantura") ||
    combined.includes("trans ")
  ) {
    recommendedAuthority =
      "Kementerian Pekerjaan Umum (Balai Besar Pelaksanaan Jalan Nasional) / SP4N-LAPOR!";
  } else if (
    params.roadClass === "primary" ||
    combined.includes("provinsi")
  ) {
    recommendedAuthority =
      "Dinas Pekerjaan Umum / Bina Marga Pemerintah Provinsi atau Kota/Kabupaten setempat via SP4N-LAPOR!";
  } else if (params.municipality) {
    recommendedAuthority = `Dinas PUPR / Bina Marga (${params.municipality}) via SP4N-LAPOR!`;
  }

  return {
    recommendedAuthority,
    uncertaintyNote:
      "Yurisdiksi jalan (Nasional / Provinsi / Kabupaten-Kota / Desa) tidak dapat diverifikasi secara definitif hanya dari koordinat. Verifikasi klasifikasi jalan di SP4N-LAPOR! sebelum menetapkan penerima laporan.",
    channelUrl: "https://www.lapor.go.id/",
  };
}
