import { NextResponse, type NextRequest } from "next/server";
import { CONFIRMATION_TYPES, type ConfirmationType } from "@/lib/domain/types";
import { checkRateLimit, getClientIdentifier } from "@/lib/security/rate-limit";
import { validateUploadedImageFile } from "@/lib/security/upload";
import { submitCommunityConfirmation } from "@/lib/services/incident-service";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ incidentNumber: string }> }
) {
  try {
    const { incidentNumber } = await params;
    const clientId = getClientIdentifier(request.headers);
    const rate = checkRateLimit(
      "confirm_incident",
      clientId,
      20,
      15 * 60 * 1000
    );
    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: `Terlalu banyak konfirmasi. Coba lagi dalam ${rate.retryAfterSeconds} detik.`,
        },
        {
          status: 429,
          headers: { "Retry-After": String(rate.retryAfterSeconds) },
        }
      );
    }

    const contentType = request.headers.get("content-type") || "";
    let confirmationTypeRaw: unknown;
    let noteRaw: unknown;
    let imageFile: File | null = null;

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      confirmationTypeRaw = formData.get("confirmationType");
      noteRaw = formData.get("note");
      const maybeFile = formData.get("image");
      if (maybeFile instanceof File && maybeFile.size > 0) {
        imageFile = maybeFile;
      }
    } else {
      const body = await request.json().catch(() => ({}));
      confirmationTypeRaw = body?.confirmationType;
      noteRaw = body?.note;
    }

    if (
      typeof confirmationTypeRaw !== "string" ||
      !(CONFIRMATION_TYPES as readonly string[]).includes(confirmationTypeRaw)
    ) {
      return NextResponse.json(
        { error: "confirmationType yang valid diperlukan." },
        { status: 400 }
      );
    }

    const image = imageFile
      ? await validateUploadedImageFile(imageFile)
      : null;

    const confirmation = await submitCommunityConfirmation({
      incidentNumber,
      confirmationType: confirmationTypeRaw as ConfirmationType,
      note: typeof noteRaw === "string" ? noteRaw.slice(0, 600) : null,
      clientIdentifier: clientId,
      image,
    });

    return NextResponse.json({ confirmation }, { status: 201 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed submitting confirmation.";
    const status =
      message.includes("already submitted") || message.includes("Unsupported")
        ? 400
        : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
