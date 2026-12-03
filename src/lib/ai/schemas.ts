import { z } from "zod";
import {
  DAMAGE_CATEGORIES,
  SEVERITY_LEVELS,
  VERIFICATION_OUTCOMES,
} from "@/lib/domain/types";

export const DamageAssessmentSchema = z.object({
  is_road_context: z.boolean().default(true),
  damage_detected: z.boolean(),
  damage_type: z.enum(DAMAGE_CATEGORIES),
  severity: z.enum(SEVERITY_LEVELS),
  road_surface: z.enum([
    "ASPHALT",
    "CONCRETE",
    "GRAVEL",
    "PAVING_BLOCK",
    "UNPAVED",
    "UNKNOWN",
  ]),
  safety_risk: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]),
  evidence_quality: z.enum(["GOOD", "FAIR", "POOR", "UNUSABLE"]),
  confidence: z.number().min(0).max(1),
  observations: z.array(z.string().min(1).max(300)).min(1).max(8),
  limitations: z.array(z.string().min(1).max(300)).min(1).max(8),
  needs_human_review: z.boolean(),
  recommended_action: z.string().min(3).max(400),
  rejection_reason: z.string().max(400).nullable().optional().default(null),
});

export type DamageAssessmentOutput = z.infer<typeof DamageAssessmentSchema>;

export const RepairVerificationSchema = z.object({
  same_location_plausible: z.boolean(),
  location_match_confidence: z.number().min(0).max(1),
  verification_outcome: z.enum(VERIFICATION_OUTCOMES),
  evidence_quality: z.enum(["GOOD", "FAIR", "POOR", "UNUSABLE"]),
  confidence: z.number().min(0).max(1),
  observations: z.array(z.string().min(1).max(300)).min(1).max(8),
  limitations: z.array(z.string().min(1).max(300)).min(1).max(8),
  needs_human_review: z.boolean(),
  recommended_action: z.string().min(3).max(400),
});

export type RepairVerificationOutput = z.infer<typeof RepairVerificationSchema>;
