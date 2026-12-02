import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { handleRouteError, jsonError } from "@/lib/api";
import { getSessionUser, getUnlockedMemberIds } from "@/lib/auth";
import { deleteCloudinaryAsset } from "@/lib/cloudinary";
import { DOCUMENT_TYPE_PRESETS } from "@/lib/constants";
import { deleteLocalDemoFile, demoDb, isLocalDbMode } from "@/lib/demoStore";
import { isMemberLocked, type MemberLockInfo } from "@/lib/familyAccess";
import { connectToDatabase } from "@/lib/mongodb";
import { serializeDocument } from "@/lib/serializers";
import { parseOptionalDate, updateDocumentSchema } from "@/lib/validators";
import { DocumentItem } from "@/models/Document";
import { SharePack } from "@/models/SharePack";
import { User } from "@/models/User";

interface RouteContext {
  params: Promise<{ id: string }>;
}

function isPresetDocType(docType: string): boolean {
  const lower = docType.trim().toLowerCase();
  return DOCUMENT_TYPE_PRESETS.some((p) => p.name.toLowerCase() === lower);
}

async function destroyRemovedAssets(
  files: Array<{
    publicId: string;
    resourceType: "image" | "raw";
    deliveryType: "authenticated" | "upload" | "local";
    format: string;
  }>
) {
  await Promise.allSettled(
    files.map((f) =>
      f.deliveryType === "local"
        ? Promise.resolve(deleteLocalDemoFile(f.publicId))
        : deleteCloudinaryAsset(f)
    )
  );
}

export async function GET(_request: Request, context: RouteContext) {
  try {
    const session = await getSessionUser();
    if (!session) return jsonError("Unauthorized", 401);

    const { id } = await context.params;
    const unlockedMemberIds = await getUnlockedMemberIds(session.userId);

    if (isLocalDbMode()) {
      const user = await demoDb.findUserById(session.userId);
      if (!user) return jsonError("Unauthorized", 401);
      const doc = await demoDb.getDocument(session.userId, id);
      if (!doc) return jsonError("Document not found", 404);
      const locks: MemberLockInfo[] = user.members.map((m) => ({
        id: m.id,
        hasPin: Boolean(m.pinHash),
      }));
      if (isMemberLocked(locks, unlockedMemberIds, doc.memberId)) {
        return jsonError("This profile is PIN-locked.", 423);
      }
      return NextResponse.json({ document: doc });
    }

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return jsonError("Document not found", 404);
    }

    await connectToDatabase();
    const [user, doc] = await Promise.all([
      User.findById(session.userId),
      DocumentItem.findOne({ _id: id, userId: session.userId }),
    ]);
    if (!user) return jsonError("Unauthorized", 401);
    if (!doc) return jsonError("Document not found", 404);

    const locks: MemberLockInfo[] = user.members.map((m) => ({
      id: m._id.toString(),
      hasPin: Boolean(m.pinHash),
    }));
    if (isMemberLocked(locks, unlockedMemberIds, doc.memberId)) {
      return jsonError("This profile is PIN-locked.", 423);
    }

    return NextResponse.json({ document: serializeDocument(doc) });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const session = await getSessionUser();
    if (!session) return jsonError("Unauthorized", 401);

    const { id } = await context.params;
    const body = await request.json();
    const parsed = updateDocumentSchema.parse(body);

    if (parsed.files !== undefined) {
      const expectedPrefix = `docunest/${session.userId}/`;
      const hasUnauthorizedAsset = parsed.files.some(
        (f) => !f.publicId.startsWith(expectedPrefix)
      );
      if (hasUnauthorizedAsset) {
        return jsonError("Invalid file reference detected.", 403);
      }
    }

    const parsedIssue = parseOptionalDate(parsed.issueDate);
    const parsedExpiry = parseOptionalDate(parsed.expiryDate);
    const unlockedMemberIds = await getUnlockedMemberIds(session.userId);

    if (isLocalDbMode()) {
      const user = await demoDb.findUserById(session.userId);
      if (!user) return jsonError("Unauthorized", 401);
      const existingDoc = await demoDb.getDocument(session.userId, id);
      if (!existingDoc) return jsonError("Document not found", 404);

      const locks: MemberLockInfo[] = user.members.map((m) => ({
        id: m.id,
        hasPin: Boolean(m.pinHash),
      }));
      if (isMemberLocked(locks, unlockedMemberIds, existingDoc.memberId)) {
        return jsonError("Unlock this member's profile PIN to edit this document.", 423);
      }
      if (parsed.memberId !== undefined && parsed.memberId !== null) {
        if (!user.members.some((m) => m.id === parsed.memberId)) {
          return jsonError("Selected family member was not found.", 400);
        }
        if (isMemberLocked(locks, unlockedMemberIds, parsed.memberId)) {
          return jsonError("Unlock the target member's profile PIN first.", 423);
        }
      }

      const result = await demoDb.updateDocument(
        session.userId,
        id,
        {
          memberId: parsed.memberId,
          title: parsed.title,
          category: parsed.category,
          docType: parsed.docType,
          documentNumber: parsed.documentNumber,
          holderName: parsed.holderName,
          issuer: parsed.issuer,
          issueDate:
            parsedIssue === undefined
              ? undefined
              : parsedIssue
                ? parsedIssue.toISOString()
                : null,
          expiryDate:
            parsedExpiry === undefined
              ? undefined
              : parsedExpiry
                ? parsedExpiry.toISOString()
                : null,
          notes: parsed.notes,
          tags:
            parsed.tags !== undefined
              ? Array.from(new Set(parsed.tags.map((t) => t.trim()).filter(Boolean)))
              : undefined,
          isPinned: parsed.isPinned,
          files: parsed.files,
          restore: parsed.restore,
        },
        parsed.docType ? isPresetDocType(parsed.docType) : true
      );
      if (!result) return jsonError("Document not found", 404);
      if (result.removedFiles.length > 0) {
        await destroyRemovedAssets(result.removedFiles);
      }
      return NextResponse.json({
        document: result.document,
        ...(result.customTypes ? { customTypes: result.customTypes } : {}),
      });
    }

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return jsonError("Document not found", 404);
    }

    await connectToDatabase();
    const [user, doc] = await Promise.all([
      User.findById(session.userId),
      DocumentItem.findOne({ _id: id, userId: session.userId }),
    ]);
    if (!user) return jsonError("Unauthorized", 401);
    if (!doc) return jsonError("Document not found", 404);

    const locks: MemberLockInfo[] = user.members.map((m) => ({
      id: m._id.toString(),
      hasPin: Boolean(m.pinHash),
    }));
    if (isMemberLocked(locks, unlockedMemberIds, doc.memberId)) {
      return jsonError("Unlock this member's profile PIN to edit this document.", 423);
    }
    if (parsed.memberId !== undefined && parsed.memberId !== null) {
      if (!user.members.some((m) => m._id.toString() === parsed.memberId)) {
        return jsonError("Selected family member was not found.", 400);
      }
      if (isMemberLocked(locks, unlockedMemberIds, parsed.memberId)) {
        return jsonError("Unlock the target member's profile PIN first.", 423);
      }
    }

    if (parsed.restore) doc.deletedAt = null;
    if (parsed.memberId !== undefined) doc.memberId = parsed.memberId;
    if (parsed.title !== undefined) doc.title = parsed.title;
    if (parsed.category !== undefined) doc.category = parsed.category;
    if (parsed.docType !== undefined) doc.docType = parsed.docType;
    if (parsed.documentNumber !== undefined) doc.documentNumber = parsed.documentNumber;
    if (parsed.holderName !== undefined) doc.holderName = parsed.holderName;
    if (parsed.issuer !== undefined) doc.issuer = parsed.issuer;
    if (parsedIssue !== undefined) doc.issueDate = parsedIssue;
    if (parsedExpiry !== undefined) doc.expiryDate = parsedExpiry;
    if (parsed.notes !== undefined) doc.notes = parsed.notes;
    if (parsed.tags !== undefined) {
      doc.tags = Array.from(new Set(parsed.tags.map((t) => t.trim()).filter(Boolean)));
    }
    if (parsed.isPinned !== undefined) doc.isPinned = parsed.isPinned;

    let removedFiles: typeof doc.files = [];
    if (parsed.files !== undefined) {
      const incomingIds = new Set(parsed.files.map((f) => f.publicId));
      removedFiles = doc.files.filter((old) => !incomingIds.has(old.publicId));

      doc.files = parsed.files.map((f, idx) => ({
        publicId: f.publicId,
        resourceType: f.resourceType,
        deliveryType: f.deliveryType,
        format: f.format,
        bytes: f.bytes,
        width: f.width,
        height: f.height,
        label: f.label || `Page ${idx + 1}`,
        originalName: f.originalName,
        mimeType: f.mimeType,
        order: idx,
      }));
    }

    await doc.save();

    if (removedFiles.length > 0) {
      await destroyRemovedAssets(removedFiles);
    }

    let customTypes: string[] | undefined;
    if (parsed.docType && !isPresetDocType(parsed.docType)) {
      const exists = user.customTypes.some(
        (t) => t.toLowerCase() === parsed.docType!.toLowerCase()
      );
      if (!exists && user.customTypes.length < 40) {
        user.customTypes.push(parsed.docType);
        await user.save();
      }
      customTypes = user.customTypes;
    }

    return NextResponse.json({
      document: serializeDocument(doc),
      ...(customTypes ? { customTypes } : {}),
    });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    const session = await getSessionUser();
    if (!session) return jsonError("Unauthorized", 401);

    const { id } = await context.params;
    const { searchParams } = new URL(request.url);
    const permanent = searchParams.get("permanent") === "1";
    const unlockedMemberIds = await getUnlockedMemberIds(session.userId);

    if (isLocalDbMode()) {
      const user = await demoDb.findUserById(session.userId);
      if (!user) return jsonError("Unauthorized", 401);
      const existingDoc = await demoDb.getDocument(session.userId, id);
      if (!existingDoc) return jsonError("Document not found", 404);
      const locks: MemberLockInfo[] = user.members.map((m) => ({
        id: m.id,
        hasPin: Boolean(m.pinHash),
      }));
      if (isMemberLocked(locks, unlockedMemberIds, existingDoc.memberId)) {
        return jsonError("Unlock this member's profile PIN before deleting.", 423);
      }

      const res = await demoDb.deleteDocument(session.userId, id, permanent);
      if (!res) return jsonError("Document not found", 404);
      if (res.removedFiles && res.removedFiles.length > 0) {
        await destroyRemovedAssets(res.removedFiles);
      }
      return NextResponse.json({
        ok: true,
        ...(res.trashed ? { trashed: true, document: res.document } : { deleted: true }),
      });
    }

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return jsonError("Document not found", 404);
    }

    await connectToDatabase();
    const [user, doc] = await Promise.all([
      User.findById(session.userId),
      DocumentItem.findOne({ _id: id, userId: session.userId }),
    ]);
    if (!user) return jsonError("Unauthorized", 401);
    if (!doc) return jsonError("Document not found", 404);

    const locks: MemberLockInfo[] = user.members.map((m) => ({
      id: m._id.toString(),
      hasPin: Boolean(m.pinHash),
    }));
    if (isMemberLocked(locks, unlockedMemberIds, doc.memberId)) {
      return jsonError("Unlock this member's profile PIN before deleting.", 423);
    }

    if (!permanent && !doc.deletedAt) {
      doc.deletedAt = new Date();
      doc.isPinned = false;
      await doc.save();
      return NextResponse.json({
        ok: true,
        trashed: true,
        document: serializeDocument(doc),
      });
    }

    await destroyRemovedAssets(doc.files);
    await SharePack.updateMany(
      { userId: session.userId },
      { $pull: { documentIds: doc._id } }
    );
    await DocumentItem.deleteOne({ _id: doc._id, userId: session.userId });

    return NextResponse.json({ ok: true, deleted: true });
  } catch (err) {
    return handleRouteError(err);
  }
}
