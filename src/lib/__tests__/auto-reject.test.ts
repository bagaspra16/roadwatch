import crypto from "crypto";
import fs from "fs/promises";
import os from "os";
import path from "path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { DamageAssessmentSchema } from "@/lib/ai/schemas";
import * as groqVision from "@/lib/ai/groq-vision";
import { getRepository } from "@/lib/repositories";
import {
  purgeExpiredRejectedIncidents,
  submitAnonymousIncident,
} from "@/lib/services/incident-service";

const SAMPLE_JPEG = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
  0x01, 0x01, 0x00, 0x48, 0x00, 0x48, 0x00, 0x00, 0xff, 0xd9,
]);

let tempDir: string;
let originalCwd: string;

beforeAll(async () => {
  originalCwd = process.cwd();
  tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "roadwatch-reject-"));
  process.chdir(tempDir);
  process.env.ROADWATCH_STORAGE_MODE = "local";
});

afterAll(async () => {
  vi.restoreAllMocks();
  process.chdir(originalCwd);
  await fs.rm(tempDir, { recursive: true, force: true });
});

describe("Off-Topic Photo Auto-Rejection & 1-Minute Auto-Purge", () => {
  it("parses is_road_context=false and rejection_reason in DamageAssessmentSchema", () => {
    const parsed = DamageAssessmentSchema.safeParse({
      is_road_context: false,
      damage_detected: false,
      damage_type: "UNVERIFIABLE",
      severity: "LOW",
      road_surface: "UNKNOWN",
      safety_risk: "LOW",
      evidence_quality: "UNUSABLE",
      confidence: 0.96,
      observations: ["Photo shows an indoor coffee cup on a wooden desk"],
      limitations: ["No road or pavement surface present"],
      needs_human_review: false,
      recommended_action: "Reject off-topic submission",
      rejection_reason: "Indoor object, not a road damage photograph.",
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.is_road_context).toBe(false);
    }
  });

  it("rejects off-topic submissions, hides them from public listings, and permanently deletes them when timer expires", async () => {
    const spy = vi
      .spyOn(groqVision, "analyzeRoadDamageImage")
      .mockResolvedValue({
        status: "COMPLETED",
        modelIdentifier: "qwen/qwen3.8-27b",
        assessedAt: new Date().toISOString(),
        parsed: {
          is_road_context: false,
          damage_detected: false,
          damage_type: "UNVERIFIABLE",
          severity: "LOW",
          road_surface: "UNKNOWN",
          safety_risk: "LOW",
          evidence_quality: "UNUSABLE",
          confidence: 0.97,
          observations: ["Indoor selfie with no street visible"],
          limitations: ["Image does not show road infrastructure"],
          needs_human_review: false,
          recommended_action: "Upload a valid road photo",
          rejection_reason: "Not a road or street hazard photo.",
        },
        rawResponse: {},
        errorCode: null,
        errorMessage: null,
      });

    const buf = Buffer.concat([SAMPLE_JPEG, Buffer.from("off-topic-selfie")]);
    const res = await submitAnonymousIncident({
      image: {
        buffer: buf,
        mimeType: "image/jpeg",
        extension: "jpg",
        fileSizeBytes: buf.length,
        sha256Hash: crypto.createHash("sha256").update(buf).digest("hex"),
      },
      latitude: -6.21,
      longitude: 106.845,
      autoDeleteDelayMs: 60_000,
    });

    expect(spy).toHaveBeenCalledOnce();
    expect(res.autoRejected).toBe(true);
    expect(res.incident.status).toBe("REJECTED");
    expect(res.incident.visibility).toBe("HIDDEN");
    expect(res.autoDeleteInSeconds).toBe(60);
    expect(res.rejectionReason).toContain("Not a road");

    const repo = getRepository();
    const pub = await repo.listPublicIncidents({ page: 1, limit: 20 });
    expect(pub.items.find((i) => i.id === res.incident.id)).toBeUndefined();

    // Simulate expiration after 1 minute
    await repo.updateIncident(res.incident.id, {
      autoDeleteAt: new Date(Date.now() - 1000).toISOString(),
    });
    const purged = await purgeExpiredRejectedIncidents();
    expect(purged).toBe(1);
    expect(await repo.getIncidentById(res.incident.id)).toBeNull();
  });
});
