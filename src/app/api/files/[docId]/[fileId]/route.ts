import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { handleRouteError, jsonError } from "@/lib/api";
import { getSessionUser, getUnlockedMemberIds } from "@/lib/auth";
import { getSignedAssetUrl } from "@/lib/cloudinary";
import { demoDb, isLocalDbMode, readLocalDemoFile } from "@/lib/demoStore";
import { isMemberLocked } from "@/lib/familyAccess";
import { connectToDatabase } from "@/lib/mongodb";
import { DocumentItem } from "@/models/Document";
import { User } from "@/models/User";

interface RouteContext {
  params: Promise<{ docId: string; fileId: string }>;
}

function sanitizeFilename(input: string): string {
  return (
    input
      .replace(/[^a-zA-Z0-9._ -]/g, "_")
      .replace(/\s+/g, "_")
      .slice(0, 100) || "document"
  );
}

export async function GET(request: Request, context: RouteContext) {
  try {
    const session = await getSessionUser();
    if (!session) return jsonError("Unauthorized", 401);

    const { docId, fileId } = await context.params;
    const { searchParams } = new URL(request.url);
    const thumb = searchParams.get("thumb") === "1";
    const download = searchParams.get("download") === "1";
    const unlockedMemberIds = await getUnlockedMemberIds(session.userId);

    let docTitle = "";
    let file:
      | {
          publicId: string;
          resourceType: "image" | "raw";
          deliveryType: "authenticated" | "upload" | "local";
          format: string;
          label: string;
          mimeType: string;
        }
      | undefined;

    if (isLocalDbMode()) {
      const [user, doc] = await Promise.all([
        demoDb.findUserById(session.userId),
        demoDb.getDocument(session.userId, docId),
      ]);
      if (!user) return jsonError("Unauthorized", 401);
      if (!doc) return jsonError("Document not found", 404);
      const locks = user.members.map((m) => ({
        id: m.id,
        hasPin: Boolean(m.pinHash),
      }));
      if (isMemberLocked(locks, unlockedMemberIds, doc.memberId)) {
        return jsonError("This member's profile is PIN-locked.", 423);
      }
      docTitle = doc.title;
      file = doc.files.find((f) => f.id === fileId);
      if (!file && /^\d+$/.test(fileId)) {
        file = doc.files[Number(fileId)];
      }
    } else {
      if (!mongoose.Types.ObjectId.isValid(docId)) {
        return jsonError("Document not found", 404);
      }
      await connectToDatabase();
      const [user, doc] = await Promise.all([
        User.findById(session.userId),
        DocumentItem.findOne({ _id: docId, userId: session.userId }),
      ]);
      if (!user) return jsonError("Unauthorized", 401);
      if (!doc) return jsonError("Document not found", 404);
      const locks = user.members.map((m) => ({
        id: m._id.toString(),
        hasPin: Boolean(m.pinHash),
      }));
      if (isMemberLocked(locks, unlockedMemberIds, doc.memberId)) {
        return jsonError("This member's profile is PIN-locked.", 423);
      }
      docTitle = doc.title;
      const found =
        doc.files.find((f) => f._id?.toString() === fileId) ||
        (/^\d+$/.test(fileId) ? doc.files[Number(fileId)] : undefined);
      if (found) {
        file = {
          publicId: found.publicId,
          resourceType: found.resourceType,
          deliveryType: found.deliveryType || "authenticated",
          format: found.format,
          label: found.label,
          mimeType: found.mimeType,
        };
      }
    }

    if (!file) return jsonError("File not found", 404);

    const ext = file.format || (file.mimeType.includes("pdf") ? "pdf" : "jpg");
    const safeName = sanitizeFilename(`${docTitle}_${file.label}.${ext}`);

    if (file.deliveryType === "local") {
      const bytes = readLocalDemoFile(file.publicId);
      if (!bytes) return jsonError("Local demo file not found", 404);

      const contentType =
        file.mimeType ||
        (file.format === "pdf"
          ? "application/pdf"
          : file.format === "png"
            ? "image/png"
            : "image/jpeg");

      const headers = new Headers();
      headers.set("Content-Type", contentType);
      headers.set("Cache-Control", "private, max-age=120");
      headers.set("X-Content-Type-Options", "nosniff");
      headers.set(
        "Content-Disposition",
        `${download ? "attachment" : "inline"}; filename="${safeName}"`
      );

      return new NextResponse(new Uint8Array(bytes), { status: 200, headers });
    }

    const signedUrl = getSignedAssetUrl(file, { thumb });
    const upstream = await fetch(signedUrl, { cache: "no-store" });
    if (!upstream.ok) {
      return jsonError("Unable to retrieve file from secure storage.", 502);
    }

    const contentType =
      upstream.headers.get("content-type") ||
      file.mimeType ||
      (file.format === "pdf" ? "application/pdf" : "application/octet-stream");

    const headers = new Headers();
    headers.set("Content-Type", contentType);
    headers.set("Cache-Control", "private, max-age=120");
    headers.set("X-Content-Type-Options", "nosniff");
    headers.set(
      "Content-Disposition",
      `${download ? "attachment" : "inline"}; filename="${safeName}"`
    );

    return new NextResponse(upstream.body, {
      status: 200,
      headers,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
