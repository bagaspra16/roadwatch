import crypto from "crypto";
import { getTokenPepper } from "@/lib/env";

const REPORTER_SESSION_COOKIE = "roadwatch_reporter_session";

/**
 * Generates a unique, persistent public incident identifier: RW-YYYY-XXXXXX
 * Uses cryptographically random base32-friendly uppercase characters (avoiding O/0/I/1).
 */
export function generateIncidentNumber(date = new Date()): string {
  const year = date.getUTCFullYear();
  const alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  const bytes = crypto.randomBytes(6);
  let suffix = "";
  for (let i = 0; i < 6; i++) {
    suffix += alphabet[bytes[i]! % alphabet.length];
  }
  return `RW-${year}-${suffix}`;
}

/**
 * Generates a cryptographically secure private reporter access code:
 * Format: RWK-XXXX-XXXX-XXXX-XXXX (16 chars / ~80 bits entropy)
 */
export function generatePrivateAccessToken(): string {
  const alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  const bytes = crypto.randomBytes(16);
  const chars: string[] = [];
  for (let i = 0; i < 16; i++) {
    chars.push(alphabet[bytes[i]! % alphabet.length]!);
  }
  const raw = chars.join("");
  return `RWK-${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}-${raw.slice(12, 16)}`;
}

export function normalizeAccessToken(token: string): string {
  return token.trim().toUpperCase();
}

export function hashAccessToken(rawToken: string): string {
  const normalized = normalizeAccessToken(rawToken);
  return crypto
    .createHmac("sha256", getTokenPepper())
    .update(`access-token:${normalized}`)
    .digest("hex");
}

export function getTokenHint(rawToken: string): string {
  const clean = normalizeAccessToken(rawToken);
  return `${clean.slice(0, 7)}••••${clean.slice(-4)}`;
}

export function verifyAccessTokenHash(
  candidateToken: string,
  storedHash: string
): boolean {
  const candidateHash = hashAccessToken(candidateToken);
  const a = Buffer.from(candidateHash, "hex");
  const b = Buffer.from(storedHash, "hex");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function hashFingerprint(input: string): string {
  return crypto
    .createHmac("sha256", getTokenPepper())
    .update(`fp:${input}`)
    .digest("hex");
}

export interface ReporterSessionPayload {
  incidentId: string;
  incidentNumber: string;
  exp: number;
}

export function signReporterSession(payload: ReporterSessionPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto
    .createHmac("sha256", getTokenPepper())
    .update(`session:${encoded}`)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifyReporterSession(
  cookieValue: string | undefined | null
): ReporterSessionPayload | null {
  if (!cookieValue) return null;
  const parts = cookieValue.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac("sha256", getTokenPepper())
    .update(`session:${encoded}`)
    .digest("base64url");

  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as ReporterSessionPayload;
    if (
      !parsed.incidentId ||
      !parsed.incidentNumber ||
      typeof parsed.exp !== "number" ||
      Date.now() > parsed.exp
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function getReporterSessionCookieName(): string {
  return REPORTER_SESSION_COOKIE;
}

export function signLocalAdminSession(expMs: number): string {
  const encoded = Buffer.from(JSON.stringify({ role: "ADMIN", exp: expMs })).toString(
    "base64url"
  );
  const sig = crypto
    .createHmac("sha256", getTokenPepper())
    .update(`local-admin:${encoded}`)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifyLocalAdminSession(token: string | undefined | null): boolean {
  if (!token) return false;
  const [encoded, sig] = token.split(".");
  if (!encoded || !sig) return false;
  const expected = crypto
    .createHmac("sha256", getTokenPepper())
    .update(`local-admin:${encoded}`)
    .digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
    return parsed.role === "ADMIN" && typeof parsed.exp === "number" && Date.now() < parsed.exp;
  } catch {
    return false;
  }
}
