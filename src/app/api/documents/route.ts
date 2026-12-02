import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { handleRouteError, jsonError } from "@/lib/api";
import { getSessionUser, getUnlockedMemberIds } from "@/lib/auth";
import { deleteCloudinaryAsset } from "@/lib/cloudinary";
import { DOCUMENT_TYPE_PRESETS } from "@/lib/constants";
import { deleteLocalDemoFile, demoDb, isLocalDbMode } from "@/lib/demoStore";
import {
  ensureMongoPrimaryMember,
  getLockedMemberIdSet,
  isMemberLocked,
  type MemberLockInfo,
} from "@/lib/familyAccess";
import { connectToDatabase } from "@/lib/mongodb";
import { serializeDocument } from "@/lib/serializers";
import { createDocumentSchema, parseOptionalDate } from "@/lib/validators";
import { DocumentItem } from "@/models/Document";
import { SharePack } from "@/models/SharePack";
import { User } from "@/models/User";

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

async function purgeExpiredTrash(userId: string) {
  const cutoff = new Date(Date.now() - THIRTY_DAYS_MS);
  const expiredDocs = await DocumentItem.find({
    userId,
    deletedAt: { $ne: null, $lt: cutoff },
  });

  if (expiredDocs.length === 0) return;

  const docIds = expiredDocs.map((d) => d._id);
  const assets = expiredDocs.flatMap((d) => d.files);

  await Promise.allSettled(
    assets.map((f) =>
      f.deliveryType === "local"
        ? Promise.resolve(deleteLocalDemoFile(f.publicId))
        : deleteCloudinaryAsset(f)
    )
  );
  await SharePack.updateMany({ userId }, { $pull: { documentIds: { $in: docIds } } });
  await DocumentItem.deleteMany({ _id: { $in: docIds }, userId });
}

function isPresetDocType(docType: string): boolean {
  const lower = docType.trim().toLowerCase();
  return DOCUMENT_TYPE_PRESETS.some((p) => p.name.toLowerCase() === lower);
}

export async function GET(request: Request) {
  try {
    const session = await getSessionUser();
    if (!session) return jsonError("Unauthorized", 401);

    const { searchParams } = new URL(request.url);
    const trash = searchParams.get("trash") === "1";
    const category = searchParams.get("category");
    const search = searchParams.get("search")?.trim();
    const pinnedOnly = searchParams.get("pinned") === "1";
    const memberIdParam = searchParams.get("memberId");

    const unlockedMemberIds = await getUnlockedMemberIds(session.userId);

    if (isLocalDbMode()) {
      const user = await demoDb.findUserById(session.userId);
      if (!user) return jsonError("Unauthorized", 401);
      const memberLocks: MemberLockInfo[] = user.members.map((m) => ({
        id: m.id,
        hasPin: Boolean(m.pinHash),
      }));
      const lockedSet = getLockedMemberIdSet(memberLocks, unlockedMemberIds);

      const { documents, lockedMemberCounts } = await demoDb.listDocuments(
        session.userId,
        {
          trash,
          category,
          search,
          pinnedOnly,
          memberId: memberIdParam,
          lockedMemberIds: lockedSet,
        }
      );
      return NextResponse.json({ documents, lockedMemberCounts });
    }

    await connectToDatabase();
    await purgeExpiredTrash(session.userId);

    const user = await User.findById(session.userId);
    if (!user) return jsonError("Unauthorized", 401);
    await ensureMongoPrimaryMember(user);

    const memberLocks: MemberLockInfo[] = user.members.map((m) => ({
      id: m._id.toString(),
      hasPin: Boolean(m.pinHash),
    }));
    const lockedSet = getLockedMemberIdSet(memberLocks, unlockedMemberIds);

    const baseFilter: Record<string, unknown> = {
      userId: new mongoose.Types.ObjectId(session.userId),
      deletedAt: trash ? { $ne: null } : null,
    };

    const lockedMemberCounts: Record<string, number> = {};
    if (lockedSet.size > 0) {
      const lockedList = Array.from(lockedSet);
      const agg = await DocumentItem.aggregate<{ _id: string; count: number }>([
        {
          $match: {
            ...baseFilter,
            memberId: { $in: lockedList },
          },
        },
        { $group: { _id: "$memberId", count: { $sum: 1 } } },
      ]);
      for (const row of agg) {
        if (row._id) lockedMemberCounts[row._id] = row.count;
      }
    }

    const filter: Record<string, unknown> = { ...baseFilter };

    if (memberIdParam === "shared") {
      filter.memberId = null;
    } else if (memberIdParam && memberIdParam !== "all") {
      if (lockedSet.has(memberIdParam)) {
        return NextResponse.json({ documents: [], lockedMemberCounts });
      }
      filter.memberId = memberIdParam;
    } else if (lockedSet.size > 0) {
      filter.memberId = { $nin: Array.from(lockedSet) };
    }

    if (!trash && category && category !== "all") {
      filter.category = category;
    }

    if (!trash && pinnedOnly) {
      filter.isPinned = true;
    }

    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const regex = new RegExp(escaped, "i");
      filter.$or = [
        { title: regex },
        { docType: regex },
        { documentNumber: regex },
        { holderName: regex },
        { issuer: regex },
        { notes: regex },
        { tags: regex },
      ];
    }

    const docs = await DocumentItem.find(filter).sort(
      trash ? { deletedAt: -1 } : { isPinned: -1, updatedAt: -1 }
    );

    return NextResponse.json({
      documents: docs.map(serializeDocument),
      lockedMemberCounts,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(request: Request) {
  try {
    const session = await getSessionUser();
    if (!session) return jsonError("Unauthorized", 401);

    const body = await request.json();
    const parsed = createDocumentSchema.parse(body);

    const expectedPrefix = `docunest/${session.userId}/`;
    const hasUnauthorizedAsset = parsed.files.some(
      (f) => !f.publicId.startsWith(expectedPrefix)
    );
    if (hasUnauthorizedAsset) {
      return jsonError("Invalid file reference detected.", 403);
    }

    const parsedIssueDate = parseOptionalDate(parsed.issueDate) ?? null;
    const parsedExpiryDate = parseOptionalDate(parsed.expiryDate) ?? null;
    const normalizedTags = Array.from(
      new Set(parsed.tags.map((t) => t.trim()).filter(Boolean))
    );
    const unlockedMemberIds = await getUnlockedMemberIds(session.userId);
    const targetMemberId = parsed.memberId ?? null;

    if (isLocalDbMode()) {
      const user = await demoDb.findUserById(session.userId);
      if (!user) return jsonError("Unauthorized", 401);
      if (targetMemberId !== null) {
        const exists = user.members.some((m) => m.id === targetMemberId);
        if (!exists) return jsonError("Selected family member was not found.", 400);
        const locks = user.members.map((m) => ({
          id: m.id,
          hasPin: Boolean(m.pinHash),
        }));
        if (isMemberLocked(locks, unlockedMemberIds, targetMemberId)) {
          return jsonError("Unlock this member's profile PIN before adding documents.", 423);
        }
      }

      const result = await demoDb.createDocument(
        session.userId,
        {
          memberId: targetMemberId,
          title: parsed.title,
          category: parsed.category,
          docType: parsed.docType,
          documentNumber: parsed.documentNumber,
          holderName: parsed.holderName,
          issuer: parsed.issuer,
          issueDate: parsedIssueDate ? parsedIssueDate.toISOString() : null,
          expiryDate: parsedExpiryDate ? parsedExpiryDate.toISOString() : null,
          notes: parsed.notes,
          tags: normalizedTags,
          isPinned: parsed.isPinned,
          files: parsed.files.map((f, idx) => ({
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
          })),
        },
        isPresetDocType(parsed.docType)
      );
      return NextResponse.json(result, { status: 201 });
    }

    await connectToDatabase();
    const user = await User.findById(session.userId);
    if (!user) return jsonError("Unauthorized", 401);
    await ensureMongoPrimaryMember(user);

    if (targetMemberId !== null) {
      const exists = user.members.some((m) => m._id.toString() === targetMemberId);
      if (!exists) return jsonError("Selected family member was not found.", 400);
      const locks = user.members.map((m) => ({
        id: m._id.toString(),
        hasPin: Boolean(m.pinHash),
      }));
      if (isMemberLocked(locks, unlockedMemberIds, targetMemberId)) {
        return jsonError("Unlock this member's profile PIN before adding documents.", 423);
      }
    }

    const doc = await DocumentItem.create({
      userId: session.userId,
      memberId: targetMemberId,
      title: parsed.title,
      category: parsed.category,
      docType: parsed.docType,
      documentNumber: parsed.documentNumber,
      holderName: parsed.holderName,
      issuer: parsed.issuer,
      issueDate: parsedIssueDate,
      expiryDate: parsedExpiryDate,
      notes: parsed.notes,
      tags: normalizedTags,
      isPinned: parsed.isPinned,
      files: parsed.files.map((f, idx) => ({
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
      })),
      deletedAt: null,
    });

    let customTypes: string[] | undefined;
    if (!isPresetDocType(parsed.docType)) {
      const exists = user.customTypes.some(
        (t) => t.toLowerCase() === parsed.docType.toLowerCase()
      );
      if (!exists && user.customTypes.length < 40) {
        user.customTypes.push(parsed.docType);
        await user.save();
      }
      customTypes = user.customTypes;
    }

    return NextResponse.json(
      {
        document: serializeDocument(doc),
        ...(customTypes ? { customTypes } : {}),
      },
      { status: 201 }
    );
  } catch (err) {
    return handleRouteError(err);
  }
}
