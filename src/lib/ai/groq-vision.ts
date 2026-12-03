import { getGroqConfig } from "@/lib/env";
import {
  DamageAssessmentSchema,
  RepairVerificationSchema,
  type DamageAssessmentOutput,
  type RepairVerificationOutput,
} from "./schemas";

const GROQ_CHAT_COMPLETIONS_URL =
  "https://api.groq.com/openai/v1/chat/completions";

const INITIAL_ASSESSMENT_SYSTEM_PROMPT = `You are a cautious road-infrastructure vision triage assistant for ROADWATCH.
Your role is to analyze a single citizen-submitted photograph strictly from visible visual evidence.

STRICT RELIABILITY & CONTEXT RULES:
1. First verify whether the photo depicts a real road, street, pavement, bridge deck, sidewalk/curb, or roadside drainage context ("is_road_context").
   - If the photo is clearly off-topic or NOT a road/street context (e.g., selfie, indoor room, desk, screen/screenshot, food, animals, documents, memes, completely unrelated objects, or zoomed-out scenery with no road surface focus), set:
     "is_road_context": false,
     "damage_detected": false,
     "damage_type": "UNVERIFIABLE",
     "evidence_quality": "UNUSABLE",
     "needs_human_review": false,
     "rejection_reason": "<clear concise explanation why the photo is out of road-damage context>".
   - If the photo IS a road/street scene ("is_road_context": true) even if blurry/dark/unclear, keep "is_road_context": true and "rejection_reason": null (and set "needs_human_review": true if unclear).
2. Never fabricate visual observations. Only describe clearly visible surface features.
3. Never claim physical road depth in centimeters/inches, asphalt density, sub-base structural integrity, or engineering code compliance from a standard photo. Always list measurement/depth uncertainty in "limitations".
4. Confidence is model-reported visual certainty (0.0 to 1.0), NOT calibrated statistical probability.
5. Output ONLY valid JSON conforming exactly to this structure:
{
  "is_road_context": boolean,
  "damage_detected": boolean,
  "damage_type": "POTHOLE" | "ALLIGATOR_CRACKING" | "LONGITUDINAL_CRACK" | "TRANSVERSE_CRACK" | "RUTTING" | "SURFACE_DETERIORATION" | "FLOODING" | "ROAD_COLLAPSE" | "OTHER" | "UNVERIFIABLE",
  "severity": "LOW" | "MEDIUM" | "HIGH" | "CRITICAL",
  "road_surface": "ASPHALT" | "CONCRETE" | "GRAVEL" | "PAVING_BLOCK" | "UNPAVED" | "UNKNOWN",
  "safety_risk": "LOW" | "MEDIUM" | "HIGH" | "CRITICAL",
  "evidence_quality": "GOOD" | "FAIR" | "POOR" | "UNUSABLE",
  "confidence": number,
  "observations": string[],
  "limitations": string[],
  "needs_human_review": boolean,
  "recommended_action": string,
  "rejection_reason": string | null
}`;

const REPAIR_VERIFICATION_SYSTEM_PROMPT = `You are a cautious infrastructure audit assistant for ROADWATCH comparing a BEFORE photograph (image 1) and an AFTER photograph (image 2).

STRICT RELIABILITY RULES:
1. Do NOT claim the two photographs show the exact same physical road location with certainty unless clear stationary landmarks/geometry match. If uncertain or incomparable (different angles, blurry, dark, obstructed), set "verification_outcome": "UNVERIFIABLE" and "needs_human_review": true.
2. Distinguish clearly between:
   - "REPAIRED": original damage appears filled/resurfaced and no residual defect is visible.
   - "PARTIALLY_REPAIRED": repair work is visible, but rough edges, subsidence, or partial damage remain.
   - "STILL_DAMAGED": original defect remains largely unaddressed.
   - "RECURRENCE": repair patch appears present, but cracking/potholing has re-opened.
   - "UNVERIFIABLE": insufficient quality or unmatched framing prevents reliable comparison.
3. Output ONLY valid JSON conforming exactly to this structure:
{
  "same_location_plausible": boolean,
  "location_match_confidence": number,
  "verification_outcome": "REPAIRED" | "PARTIALLY_REPAIRED" | "STILL_DAMAGED" | "RECURRENCE" | "UNVERIFIABLE",
  "evidence_quality": "GOOD" | "FAIR" | "POOR" | "UNUSABLE",
  "confidence": number,
  "observations": string[],
  "limitations": string[],
  "needs_human_review": boolean,
  "recommended_action": string
}`;

export interface AiCallResult<T> {
  status: "COMPLETED" | "FAILED" | "SKIPPED_NO_CONFIG";
  modelIdentifier: string;
  assessedAt: string;
  parsed: T | null;
  rawResponse: unknown;
  errorCode: string | null;
  errorMessage: string | null;
}

function bufferToDataUrl(buffer: Buffer, mimeType: string): string {
  return `data:${mimeType};base64,${buffer.toString("base64")}`;
}

function extractJsonObject(rawText: string): unknown {
  const trimmed = rawText.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start >= 0 && end > start) {
      return JSON.parse(trimmed.slice(start, end + 1));
    }
    throw new Error("Model response did not contain a valid JSON object.");
  }
}

function isTransientHttpStatus(status: number): boolean {
  return status === 408 || status === 429 || (status >= 500 && status <= 599);
}

async function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function callGroqVision<T>(params: {
  systemPrompt: string;
  userContent: Array<
    | { type: "text"; text: string }
    | { type: "image_url"; image_url: { url: string } }
  >;
  schema: { safeParse: (v: unknown) => { success: true; data: T } | { success: false; error: { message: string } } };
}): Promise<AiCallResult<T>> {
  const assessedAt = new Date().toISOString();
  const config = getGroqConfig();

  if (!config) {
    return {
      status: "SKIPPED_NO_CONFIG",
      modelIdentifier: process.env.GROQ_VISION_MODEL?.trim() || "unconfigured",
      assessedAt,
      parsed: null,
      rawResponse: null,
      errorCode: "GROQ_NOT_CONFIGURED",
      errorMessage:
        "GROQ_API_KEY or GROQ_VISION_MODEL is not configured. Incident queued for manual/pending review.",
    };
  }

  const maxAttempts = 3; // 1 initial + up to 2 controlled retries on transient errors
  let lastErrorCode = "GROQ_UNKNOWN_ERROR";
  let lastErrorMessage = "Unknown AI inference error.";
  let lastRaw: unknown = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const response = await fetch(GROQ_CHAT_COMPLETIONS_URL, {
        method: "POST",
        signal: AbortSignal.timeout(25000),
        headers: {
          Authorization: `Bearer ${config.apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: config.model,
          temperature: 0.1,
          max_completion_tokens: 1400,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: params.systemPrompt },
            { role: "user", content: params.userContent },
          ],
        }),
      });

      const responseJson = await response.json().catch(() => null);
      lastRaw = responseJson;

      if (!response.ok) {
        lastErrorCode = `GROQ_HTTP_${response.status}`;
        lastErrorMessage =
          responseJson?.error?.message ||
          `Groq API responded with HTTP ${response.status}.`;

        if (isTransientHttpStatus(response.status) && attempt < maxAttempts) {
          await sleep(600 * attempt);
          continue;
        }
        break;
      }

      const contentText: string | undefined =
        responseJson?.choices?.[0]?.message?.content;

      if (!contentText || typeof contentText !== "string") {
        lastErrorCode = "GROQ_EMPTY_RESPONSE";
        lastErrorMessage = "Groq returned an empty completion payload.";
        if (attempt < maxAttempts) {
          await sleep(400 * attempt);
          continue;
        }
        break;
      }

      const parsedJson = extractJsonObject(contentText);
      const validated = params.schema.safeParse(parsedJson);

      if (!validated.success) {
        lastErrorCode = "AI_SCHEMA_VALIDATION_FAILED";
        lastErrorMessage = `Structured output failed schema validation: ${validated.error.message}`;
        if (attempt < maxAttempts) {
          await sleep(400 * attempt);
          continue;
        }
        break;
      }

      return {
        status: "COMPLETED",
        modelIdentifier: config.model,
        assessedAt,
        parsed: validated.data,
        rawResponse: responseJson,
        errorCode: null,
        errorMessage: null,
      };
    } catch (err) {
      const isTimeout =
        err instanceof Error &&
        (err.name === "TimeoutError" || err.name === "AbortError");
      lastErrorCode = isTimeout ? "GROQ_TIMEOUT" : "GROQ_NETWORK_ERROR";
      lastErrorMessage =
        err instanceof Error ? err.message : "Failed calling Groq API.";

      if (attempt < maxAttempts) {
        await sleep(600 * attempt);
        continue;
      }
    }
  }

  return {
    status: "FAILED",
    modelIdentifier: config.model,
    assessedAt,
    parsed: null,
    rawResponse: lastRaw,
    errorCode: lastErrorCode,
    errorMessage: lastErrorMessage,
  };
}

export async function analyzeRoadDamageImage(params: {
  imageBuffer: Buffer;
  mimeType: string;
  reporterHintCategory?: string | null;
  reporterDescription?: string | null;
}): Promise<AiCallResult<DamageAssessmentOutput>> {
  const dataUrl = bufferToDataUrl(params.imageBuffer, params.mimeType);
  const contextLines = [
    "Analyze this road photograph for visible pavement/road damage.",
    params.reporterHintCategory
      ? `Reporter optional category hint (treat skeptically, verify visually): ${params.reporterHintCategory}`
      : null,
    params.reporterDescription
      ? `Reporter note: ${params.reporterDescription.slice(0, 300)}`
      : null,
  ]
    .filter(Boolean)
    .join("\n");

  return callGroqVision<DamageAssessmentOutput>({
    systemPrompt: INITIAL_ASSESSMENT_SYSTEM_PROMPT,
    userContent: [
      { type: "text", text: contextLines },
      { type: "image_url", image_url: { url: dataUrl } },
    ],
    schema: DamageAssessmentSchema,
  });
}

export async function compareRepairEvidenceImages(params: {
  beforeBuffer: Buffer;
  beforeMimeType: string;
  afterBuffer: Buffer;
  afterMimeType: string;
  originalDamageType: string;
  notes?: string | null;
}): Promise<AiCallResult<RepairVerificationOutput>> {
  const beforeUrl = bufferToDataUrl(params.beforeBuffer, params.beforeMimeType);
  const afterUrl = bufferToDataUrl(params.afterBuffer, params.afterMimeType);

  const prompt = [
    `Compare Image 1 (BEFORE — reported as ${params.originalDamageType}) with Image 2 (AFTER — current road condition).`,
    params.notes ? `Submission note: ${params.notes.slice(0, 300)}` : null,
    "Evaluate whether the location plausibly matches and whether the original damage is repaired, partially repaired, still damaged, recurring, or unverifiable.",
  ]
    .filter(Boolean)
    .join("\n");

  return callGroqVision<RepairVerificationOutput>({
    systemPrompt: REPAIR_VERIFICATION_SYSTEM_PROMPT,
    userContent: [
      { type: "text", text: prompt },
      { type: "image_url", image_url: { url: beforeUrl } },
      { type: "image_url", image_url: { url: afterUrl } },
    ],
    schema: RepairVerificationSchema,
  });
}
