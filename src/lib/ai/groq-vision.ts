import { getGroqConfig } from "@/lib/env";
import {
  DamageAssessmentSchema,
  RepairVerificationSchema,
  type DamageAssessmentOutput,
  type RepairVerificationOutput,
} from "./schemas";

const GROQ_CHAT_COMPLETIONS_URL =
  "https://api.groq.com/openai/v1/chat/completions";

const INITIAL_ASSESSMENT_SYSTEM_PROMPT = `Anda adalah asisten triase visi infrastruktur jalan yang berhati-hati untuk MataJalan.
Tugas Anda adalah menganalisis satu foto kiriman warga secara ketat berdasarkan bukti visual yang terlihat.

ATURAN KETAT KEANDALAN & KONTEKS:
1. Pertama, pastikan apakah foto benar-benar menampilkan jalan, trotoar, permukaan perkerasan, dek jembatan, sisi/tepi jalan, atau saluran drainase tepi jalan ("is_road_context").
   - Jika foto jelas tidak relevan atau BUKAN konteks jalan (misalnya swafoto, ruangan dalam, meja, layar/tangkapan layar, makanan, hewan, dokumen, meme, objek yang sama sekali tidak terkait, atau pemandangan jauh tanpa fokus permukaan jalan), tetapkan:
     "is_road_context": false,
     "damage_detected": false,
     "damage_type": "UNVERIFIABLE",
     "evidence_quality": "UNUSABLE",
     "needs_human_review": false,
     "rejection_reason": "<penjelasan singkat dan jelas mengapa foto berada di luar konteks kerusakan jalan>".
   - Jika foto ADALAH pemandangan jalan ("is_road_context": true) meskipun buram/gelap/tidak jelas, pertahankan "is_road_context": true dan "rejection_reason": null (dan tetapkan "needs_human_review": true jika tidak jelas).
2. Jangan pernah mengarang observasi visual. Deskripsikan hanya fitur permukaan yang terlihat jelas.
3. Jangan pernah mengklaim kedalaman fisik jalan dalam sentimeter/inci, kepadatan aspal, integritas struktur lapisan bawah, atau kepatuhan kode teknik hanya dari foto biasa. Selalu cantumkan ketidakpastian pengukuran/kedalaman pada "limitations".
4. Confidence adalah keyakinan visual yang dilaporkan model (0.0 sampai 1.0), BUKAN probabilitas statistik terkalibrasi.
5. Keluarkan HANYA JSON valid yang sesuai persis dengan struktur berikut:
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
}
PENTING: Seluruh nilai teks bebas ("observations", "limitations", "recommended_action", "rejection_reason") WAJIB ditulis dalam Bahasa Indonesia yang jelas, ringkas, dan alami. Nilai enum tetap menggunakan istilah Inggris persis seperti pada skema di atas.`;

const REPAIR_VERIFICATION_SYSTEM_PROMPT = `Anda adalah asisten audit infrastruktur yang berhati-hati untuk MataJalan yang membandingkan foto SEBELUM (gambar 1) dan foto SESUDAH (gambar 2).

ATURAN KETAT KEANDALAN:
1. JANGAN mengklaim kedua foto menunjukkan lokasi jalan fisik yang persis sama dengan pasti kecuali ada penanda tetap/geometri yang jelas dan cocok. Jika tidak pasti atau tidak dapat dibandingkan (sudut berbeda, buram, gelap, terhalang), tetapkan "verification_outcome": "UNVERIFIABLE" dan "needs_human_review": true.
2. Bedakan dengan jelas antara:
   - "REPAIRED": kerusakan awal tampak telah ditambal/diperbaiki permukaannya dan tidak ada cacat sisa yang terlihat.
   - "PARTIALLY_REPAIRED": pekerjaan perbaikan terlihat, tetapi tepi kasar, penurunan permukaan, atau kerusakan sebagian masih tersisa.
   - "STILL_DAMAGED": cacat awal sebagian besar belum ditangani.
   - "RECURRENCE": tambalan perbaikan tampak ada, tetapi retak/lubang telah terbuka kembali.
   - "UNVERIFIABLE": kualitas tidak memadai atau bingkai foto tidak cocok sehingga perbandingan andal tidak mungkin dilakukan.
3. Keluarkan HANYA JSON valid yang sesuai persis dengan struktur berikut:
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
}
PENTING: Seluruh nilai teks bebas ("observations", "limitations", "recommended_action") WAJIB ditulis dalam Bahasa Indonesia yang jelas, ringkas, dan alami. Nilai enum tetap menggunakan istilah Inggris persis seperti pada skema di atas.`;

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
    throw new Error("Respons model tidak memuat objek JSON yang valid.");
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
        "GROQ_API_KEY atau GROQ_VISION_MODEL belum dikonfigurasi. Insiden diantrekan untuk tinjauan manual/tertunda.",
    };
  }

  const maxAttempts = 3; // 1 initial + up to 2 controlled retries on transient errors
  let lastErrorCode = "GROQ_UNKNOWN_ERROR";
  let lastErrorMessage = "Kesalahan inferensi AI tidak diketahui.";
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
          `Groq API merespons dengan HTTP ${response.status}.`;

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
        lastErrorMessage = "Groq mengembalikan payload penyelesaian yang kosong.";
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
        lastErrorMessage = `Keluaran terstruktur gagal validasi skema: ${validated.error.message}`;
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
        err instanceof Error ? err.message : "Gagal memanggil Groq API.";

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
    "Analisis foto jalan ini untuk mencari kerusakan permukaan/perkerasan yang terlihat.",
    params.reporterHintCategory
      ? `Petunjuk kategori opsional dari pelapor (tinjau dengan skeptis, verifikasi secara visual): ${params.reporterHintCategory}`
      : null,
    params.reporterDescription
      ? `Catatan pelapor: ${params.reporterDescription.slice(0, 300)}`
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
    `Bandingkan Gambar 1 (SEBELUM — dilaporkan sebagai ${params.originalDamageType}) dengan Gambar 2 (SESUDAH — kondisi jalan saat ini).`,
    params.notes ? `Catatan pengiriman: ${params.notes.slice(0, 300)}` : null,
    "Nilai apakah lokasi kemungkinan besar cocok dan apakah kerusakan awal telah diperbaiki, diperbaiki sebagian, masih rusak, berulang, atau tidak dapat diverifikasi.",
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
