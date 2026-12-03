import crypto from "crypto";
import fs from "fs/promises";
import os from "os";
import path from "path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  adminReviewRepairVerification,
  prepareOfficialComplaintPackage,
  recordOfficialSubmissionReference,
  submitAnonymousIncident,
  submitCommunityConfirmation,
  submitRepairVerificationEvidence,
  verifyAnonymousReportAccess,
} from "@/lib/services/incident-service";

const SAMPLE_JPEG = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
  0x01, 0x01, 0x00, 0x48, 0x00, 0x48, 0x00, 0x00, 0xff, 0xd9,
]);

function makeTestUpload(tag: string) {
  const buf = Buffer.concat([SAMPLE_JPEG, Buffer.from(tag)]);
  return {
    buffer: buf,
    mimeType: "image/jpeg" as const,
    extension: "jpg" as const,
    fileSizeBytes: buf.length,
    sha256Hash: crypto.createHash("sha256").update(buf).digest("hex"),
  };
}

let tempDir: string;
let originalCwd: string;

beforeAll(async () => {
  originalCwd = process.cwd();
  tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "roadwatch-test-"));
  process.chdir(tempDir);
  process.env.ROADWATCH_STORAGE_MODE = "local";
  delete process.env.GROQ_API_KEY;
  delete process.env.GROQ_VISION_MODEL;
});

afterAll(async () => {
  process.chdir(originalCwd);
  await fs.rm(tempDir, { recursive: true, force: true });
});

describe("End-to-End ROADWATCH Incident Chain (Offline / AI-Fallback Mode)", () => {
  it("preserves anonymous report on AI unavailability, detects duplicates, escalates, verifies repair, and schedules 30/60/90-day checkpoints", async () => {
    // 1. Anonymous submission without Groq keys -> must still persist in PENDING_AI_REVIEW
    const created = await submitAnonymousIncident({
      image: makeTestUpload("initial-1"),
      latitude: -6.21,
      longitude: 106.845,
      locationDescription: "Near Sudirman bus stop",
      roadName: "Jl. Sudirman",
      municipality: "Jakarta Selatan",
      description: "Deep pothole on outer lane",
      reporterDamageType: "POTHOLE",
      ipHash: "test-ip-hash",
    });

    expect(created.incident.incidentNumber).toMatch(/^RW-\d{4}-/);
    expect(created.incident.status).toBe("PENDING_AI_REVIEW");
    expect(created.incident.aiProcessingStatus).toBe("SKIPPED_NO_CONFIG");
    expect(created.privateAccessToken).toMatch(/^RWK-/);

    // 2. Private access recovery succeeds with valid token and fails with wrong token
    const unlocked = await verifyAnonymousReportAccess({
      incidentNumber: created.incident.incidentNumber,
      accessToken: created.privateAccessToken,
    });
    expect(unlocked.incident.id).toBe(created.incident.id);

    await expect(
      verifyAnonymousReportAccess({
        incidentNumber: created.incident.incidentNumber,
        accessToken: "RWK-WRONG-TOKEN-HERE-1234",
      })
    ).rejects.toThrow();

    // 3. Nearby submission (~10m away) triggers duplicate suggestion without deleting submission
    const nearby = await submitAnonymousIncident({
      image: makeTestUpload("nearby-2"),
      latitude: -6.21005,
      longitude: 106.84505,
      description: "Same pothole near Sudirman bus stop",
      reporterDamageType: "POTHOLE",
    });
    expect(nearby.nearbyDuplicates.length).toBeGreaterThanOrEqual(1);
    expect(nearby.nearbyDuplicates[0]?.incidentNumber).toBe(
      created.incident.incidentNumber
    );

    // 4. Community confirmation + throttling
    await submitCommunityConfirmation({
      incidentNumber: created.incident.incidentNumber,
      confirmationType: "STILL_DAMAGED",
      note: "Still open this morning",
      clientIdentifier: "citizen-browser-1",
    });
    await expect(
      submitCommunityConfirmation({
        incidentNumber: created.incident.incidentNumber,
        confirmationType: "STILL_DAMAGED",
        clientIdentifier: "citizen-browser-1",
      })
    ).rejects.toThrow(/15 minutes/);

    // 5. SP4N-LAPOR! Complaint Preparation & Official Reference Recording
    const prepared = await prepareOfficialComplaintPackage({
      incidentNumber: created.incident.incidentNumber,
    });
    expect(prepared.submissionStatus).toBe("PREPARED");

    const submitted = await recordOfficialSubmissionReference({
      submissionId: prepared.id,
      externalTicketNumber: "LAPOR-2026-9910",
      actorType: "ANONYMOUS_REPORTER",
    });
    expect(submitted.submissionStatus).toBe("SUBMITTED_BY_USER");

    // 6. Repair Verification submission + Admin human review starting 30/60/90 monitoring
    const repairSub = await submitRepairVerificationEvidence({
      incidentNumber: created.incident.incidentNumber,
      image: makeTestUpload("after-repair"),
      uploadedByType: "ANONYMOUS_REPORTER",
      notes: "Resurfaced with hotmix",
    });
    expect(repairSub.verification.aiRecommendedOutcome).toBe("UNVERIFIABLE");

    const reviewed = await adminReviewRepairVerification({
      verificationId: repairSub.verification.id,
      humanDecision: "OVERRIDDEN",
      finalOutcome: "REPAIRED",
      overrideReason: "Verified clear before/after asphalt patch on inspection.",
      reviewerId: "admin-1",
    });
    expect(reviewed.checkpointsCreated.map((c) => c.checkpointDay)).toEqual([
      30, 60, 90,
    ]);
  });
});
