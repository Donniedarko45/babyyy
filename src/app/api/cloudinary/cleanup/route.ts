import { NextResponse } from "next/server";
import { z } from "zod";
import { handleRouteError, jsonError } from "@/lib/api";
import { getSessionUser } from "@/lib/auth";
import { deleteCloudinaryAsset } from "@/lib/cloudinary";
import { deleteLocalDemoFile } from "@/lib/demoStore";

const cleanupSchema = z.object({
  publicId: z.string().trim().min(1),
  resourceType: z.enum(["image", "raw"]),
  deliveryType: z.enum(["authenticated", "upload", "local"]).default("authenticated"),
});

export async function POST(request: Request) {
  try {
    const session = await getSessionUser();
    if (!session) return jsonError("Unauthorized", 401);

    const body = await request.json();
    const parsed = cleanupSchema.parse(body);

    const expectedPrefix = `docunest/${session.userId}/`;
    if (!parsed.publicId.startsWith(expectedPrefix)) {
      return jsonError("Forbidden asset reference", 403);
    }

    if (parsed.deliveryType === "local") {
      deleteLocalDemoFile(parsed.publicId);
    } else {
      await deleteCloudinaryAsset({
        publicId: parsed.publicId,
        resourceType: parsed.resourceType,
        deliveryType: parsed.deliveryType,
        format: "",
      });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleRouteError(err);
  }
}
