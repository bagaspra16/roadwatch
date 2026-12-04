import { describe, expect, it } from "vitest";
import {
  DamageAssessmentSchema,
  RepairVerificationSchema,
} from "@/lib/ai/schemas";
import {
  assertValidStatusTransition,
  canTransitionStatus,
} from "@/lib/domain/lifecycle";
import {
  buildGoogleMapsLink,
  haversineDistanceMeters,
  isValidCoordinates,
  recommendRoadAuthority,
} from "@/lib/geo/spatial";

describe("Incident Lifecycle State Machine", () => {
  it("blocks invalid shortcut from REPAIR_CLAIMED straight to VERIFIED_RESOLVED", () => {
    expect(canTransitionStatus("REPAIR_CLAIMED", "VERIFIED_RESOLVED")).toBe(false);
    expect(() =>
      assertValidStatusTransition("REPAIR_CLAIMED", "VERIFIED_RESOLVED")
    ).toThrow();
    expect(canTransitionStatus("REPAIR_CLAIMED", "VERIFICATION_PENDING")).toBe(true);
  });

  it("allows controlled progression through verification to 30/60/90 monitoring", () => {
    expect(canTransitionStatus("PUBLISHED", "READY_FOR_SUBMISSION")).toBe(true);
    expect(
      canTransitionStatus("READY_FOR_SUBMISSION", "SUBMITTED_TO_AUTHORITY")
    ).toBe(true);
    expect(
      canTransitionStatus("VERIFICATION_PENDING", "MONITORING_30_60_90")
    ).toBe(true);
  });
});

describe("Geospatial Utilities & Authority Recommendation", () => {
  it("validates coordinates and computes Haversine distance", () => {
    expect(isValidCoordinates(-6.2088, 106.8456)).toBe(true);
    expect(isValidCoordinates(0, 0)).toBe(false);
    expect(isValidCoordinates(95, 106)).toBe(false);

    const dist = haversineDistanceMeters(-6.2088, 106.8456, -6.209, 106.8458);
    expect(dist).toBeGreaterThan(25);
    expect(dist).toBeLessThan(40);
    expect(buildGoogleMapsLink(-6.2088, 106.8456)).toContain(
      "google.com/maps/search/?api=1&query=-6.208800,106.845600"
    );
  });

  it("includes explicit jurisdictional uncertainty in road authority recommendations", () => {
    const rec = recommendRoadAuthority({
      roadName: "Jl. Sudirman",
      municipality: "Jakarta",
    });
    expect(rec.channelUrl).toBe("https://www.lapor.go.id/");
    expect(rec.uncertaintyNote.toLowerCase()).toContain(
      "tidak dapat diverifikasi secara definitif"
    );
  });
});

describe("AI Vision Structured Output Schemas", () => {
  it("validates well-formed damage assessment JSON and rejects malformed payloads", () => {
    const valid = DamageAssessmentSchema.safeParse({
      damage_detected: true,
      damage_type: "POTHOLE",
      severity: "HIGH",
      road_surface: "ASPHALT",
      safety_risk: "HIGH",
      evidence_quality: "GOOD",
      confidence: 0.91,
      observations: ["Visible depression in road surface"],
      limitations: ["Actual depth cannot be determined from this image alone"],
      needs_human_review: false,
      recommended_action: "Inspect road lane promptly",
    });
    expect(valid.success).toBe(true);

    const invalid = DamageAssessmentSchema.safeParse({
      damage_detected: true,
      damage_type: "UNKNOWN_TYPE",
      confidence: 2.5,
    });
    expect(invalid.success).toBe(false);
  });

  it("validates repair verification comparison schema", () => {
    const valid = RepairVerificationSchema.safeParse({
      same_location_plausible: true,
      location_match_confidence: 0.85,
      verification_outcome: "REPAIRED",
      evidence_quality: "GOOD",
      confidence: 0.88,
      observations: ["Pothole depression has been filled with fresh asphalt"],
      limitations: ["Sub-base compaction cannot be verified from surface image"],
      needs_human_review: true,
      recommended_action: "Confirm repair and initiate 30/60/90-day monitoring",
    });
    expect(valid.success).toBe(true);
  });
});
