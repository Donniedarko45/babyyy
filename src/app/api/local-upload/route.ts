import { NextResponse } from "next/server";
import { handleRouteError, jsonError } from "@/lib/api";
import { getSessionUser } from "@/lib/auth";
import { isLocalFileMode, saveLocalDemoFile } from "@/lib/demoStore";

const MAX_BYTES = 12 * 1024 * 1024;

export async function POST(request: Request) {
  try {
    if (!isLocalFileMode()) {
      return jsonError("Local upload is disabled when Cloudinary is configured.", 403);
    }

    const session = await getSessionUser();
    if (!session) return jsonError("Unauthorized", 401);

    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return jsonError("No file provided", 400);
    }
    if (file.size > MAX_BYTES) {
      return jsonError("File exceeds 12 MB limit", 400);
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const saved = saveLocalDemoFile({
      userId: session.userId,
      buffer,
      originalName: file.name || "upload",
      mimeType: file.type || "application/octet-stream",
    });

    return NextResponse.json({
      public_id: saved.publicId,
      resource_type: saved.resourceType,
      delivery_type: saved.deliveryType,
      format: saved.format,
      bytes: saved.bytes,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
