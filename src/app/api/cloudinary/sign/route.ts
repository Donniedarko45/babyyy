import { NextResponse } from "next/server";
import { z } from "zod";
import { handleRouteError, jsonError } from "@/lib/api";
import { getSessionUser } from "@/lib/auth";
import { generateSignedUploadParams, isCloudinaryConfigured } from "@/lib/cloudinary";

const signRequestSchema = z.object({
  resourceType: z.enum(["image", "raw"]).default("image"),
  memberId: z.string().trim().max(40).nullable().optional(),
});

export async function POST(request: Request) {
  try {
    const session = await getSessionUser();
    if (!session) {
      return jsonError("Unauthorized", 401);
    }

    const body = await request.json().catch(() => ({}));
    const { resourceType, memberId } = signRequestSchema.parse(body);

    if (!isCloudinaryConfigured()) {
      return NextResponse.json({
        mode: "local",
        resourceType,
        type: "local",
        uploadUrl: "/api/local-upload",
      });
    }

    const params = generateSignedUploadParams(session.userId, resourceType, memberId);
    return NextResponse.json({ mode: "cloudinary", ...params });
  } catch (err) {
    return handleRouteError(err);
  }
}
