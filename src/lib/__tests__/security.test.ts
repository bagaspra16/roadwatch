import { describe, expect, it } from "vitest";
import { checkRateLimit } from "@/lib/security/rate-limit";
import {
  generateIncidentNumber,
  generatePrivateAccessToken,
  hashAccessToken,
  signLocalAdminSession,
  signReporterSession,
  verifyAccessTokenHash,
  verifyLocalAdminSession,
  verifyReporterSession,
} from "@/lib/security/tokens";
import { detectImageMimeFromMagicBytes } from "@/lib/security/upload";

describe("Security: Tokens & Reporter Sessions", () => {
  it("generates persistent incident numbers and high-entropy private access codes", () => {
    const id = generateIncidentNumber(new Date("2026-12-04T00:00:00Z"));
    expect(id).toMatch(/^RW-2026-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$/);

    const token = generatePrivateAccessToken();
    expect(token).toMatch(/^RWK-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/);

    const hash = hashAccessToken(token);
    expect(hash).toHaveLength(64);
    expect(hash).not.toContain(token);
    expect(verifyAccessTokenHash(token.toLowerCase(), hash)).toBe(true);
    expect(verifyAccessTokenHash("RWK-AAAA-BBBB-CCCC-DDDD", hash)).toBe(false);
  });

  it("signs and verifies reporter sessions while rejecting tampered cookies", () => {
    const signed = signReporterSession({
      incidentId: "inc-123",
      incidentNumber: "RW-2026-ABC123",
      exp: Date.now() + 60_000,
    });
    const verified = verifyReporterSession(signed);
    expect(verified?.incidentId).toBe("inc-123");

    const tampered = `x${signed.slice(1)}`;
    expect(verifyReporterSession(tampered)).toBeNull();
  });

  it("signs and verifies admin passcode sessions while rejecting tampered or expired tokens", () => {
    const valid = signLocalAdminSession(Date.now() + 60_000);
    expect(verifyLocalAdminSession(valid)).toBe(true);

    const tampered = `x${valid.slice(1)}`;
    expect(verifyLocalAdminSession(tampered)).toBe(false);

    const expired = signLocalAdminSession(Date.now() - 1_000);
    expect(verifyLocalAdminSession(expired)).toBe(false);
  });

  it("enforces sliding-window rate limits", () => {
    const id = `test-user-${Date.now()}`;
    expect(checkRateLimit("test_action", id, 2, 60_000).allowed).toBe(true);
    expect(checkRateLimit("test_action", id, 2, 60_000).allowed).toBe(true);
    const blocked = checkRateLimit("test_action", id, 2, 60_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThanOrEqual(1);
  });
});

describe("Security: Image Magic-Byte Validation", () => {
  it("detects valid JPEG, PNG, and WebP signatures", () => {
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    const webp = Buffer.from("RIFF1234WEBP", "ascii");

    expect(detectImageMimeFromMagicBytes(jpeg)?.mimeType).toBe("image/jpeg");
    expect(detectImageMimeFromMagicBytes(png)?.mimeType).toBe("image/png");
    expect(detectImageMimeFromMagicBytes(webp)?.mimeType).toBe("image/webp");
  });

  it("rejects spoofed HTML/SVG or script payloads", () => {
    const fakeSvg = Buffer.from("<svg onload=alert(1)></svg>", "utf8");
    const fakeScript = Buffer.from("#!/bin/sh\nrm -rf /", "utf8");
    expect(detectImageMimeFromMagicBytes(fakeSvg)).toBeNull();
    expect(detectImageMimeFromMagicBytes(fakeScript)).toBeNull();
  });
});
