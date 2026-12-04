import crypto from "crypto";

export const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export const ALLOWED_IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export type AllowedImageMimeType = (typeof ALLOWED_IMAGE_MIME_TYPES)[number];

export interface ValidatedImageUpload {
  buffer: Buffer;
  mimeType: AllowedImageMimeType;
  extension: "jpg" | "png" | "webp";
  fileSizeBytes: number;
  sha256Hash: string;
}

/**
 * Verifies actual binary magic bytes rather than trusting client-supplied MIME headers or filenames.
 */
export function detectImageMimeFromMagicBytes(
  buf: Buffer
): { mimeType: AllowedImageMimeType; extension: "jpg" | "png" | "webp" } | null {
  if (buf.length < 12) return null;

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { mimeType: "image/jpeg", extension: "jpg" };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { mimeType: "image/png", extension: "png" };
  }

  // WEBP: "RIFF" .... "WEBP"
  if (
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return { mimeType: "image/webp", extension: "webp" };
  }

  return null;
}

export async function validateUploadedImageFile(
  file: File
): Promise<ValidatedImageUpload> {
  if (!file || typeof file.arrayBuffer !== "function") {
    throw new Error("Tidak ada berkas gambar yang diberikan.");
  }

  if (file.size <= 0) {
    throw new Error("Berkas gambar yang diunggah kosong.");
  }

  if (file.size > MAX_IMAGE_SIZE_BYTES) {
    throw new Error("Gambar melebihi ukuran maksimum yang diizinkan 10 MB.");
  }

  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  const detected = detectImageMimeFromMagicBytes(buffer);
  if (!detected) {
    throw new Error(
      "Unsupported or corrupted image file. Only valid JPEG, PNG, and WebP photographs are accepted."
    );
  }

  const sha256Hash = crypto.createHash("sha256").update(buffer).digest("hex");

  return {
    buffer,
    mimeType: detected.mimeType,
    extension: detected.extension,
    fileSizeBytes: buffer.length,
    sha256Hash,
  };
}

export function buildStoragePath(
  incidentId: string,
  stage: string,
  extension: "jpg" | "png" | "webp"
): string {
  const id = crypto.randomUUID();
  const safeStage = stage.toLowerCase().replace(/[^a-z0-9_-]/g, "");
  return `incidents/${incidentId}/${safeStage}-${id}.${extension}`;
}
