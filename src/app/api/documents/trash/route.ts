import { NextResponse } from "next/server";
import { handleRouteError, jsonError } from "@/lib/api";
import { getSessionUser, getUnlockedMemberIds } from "@/lib/auth";
import { deleteCloudinaryAsset } from "@/lib/cloudinary";
import { deleteLocalDemoFile, demoDb, isLocalDbMode } from "@/lib/demoStore";
import { getLockedMemberIdSet } from "@/lib/familyAccess";
import { connectToDatabase } from "@/lib/mongodb";
import { DocumentItem } from "@/models/Document";
import { SharePack } from "@/models/SharePack";
import { User } from "@/models/User";

export async function DELETE() {
  try {
    const session = await getSessionUser();
    if (!session) return jsonError("Unauthorized", 401);

    const unlockedMemberIds = await getUnlockedMemberIds(session.userId);

    if (isLocalDbMode()) {
      const user = await demoDb.findUserById(session.userId);
      const lockedSet = user
        ? getLockedMemberIdSet(
            user.members.map((m) => ({ id: m.id, hasPin: Boolean(m.pinHash) })),
            unlockedMemberIds
          )
        : new Set<string>();
      const { count, removedFiles } = await demoDb.emptyTrash(
        session.userId,
        lockedSet
      );
      await Promise.allSettled(
        removedFiles.map((f) =>
          f.deliveryType === "local"
            ? Promise.resolve(deleteLocalDemoFile(f.publicId))
            : deleteCloudinaryAsset(f)
        )
      );
      return NextResponse.json({ ok: true, count });
    }

    await connectToDatabase();
    const user = await User.findById(session.userId);
    const lockedSet = user
      ? getLockedMemberIdSet(
          user.members.map((m) => ({
            id: m._id.toString(),
            hasPin: Boolean(m.pinHash),
          })),
          unlockedMemberIds
        )
      : new Set<string>();

    const filter: Record<string, unknown> = {
      userId: session.userId,
      deletedAt: { $ne: null },
    };
    if (lockedSet.size > 0) {
      filter.memberId = { $nin: Array.from(lockedSet) };
    }

    const trashedDocs = await DocumentItem.find(filter);

    if (trashedDocs.length === 0) {
      return NextResponse.json({ ok: true, count: 0 });
    }

    const docIds = trashedDocs.map((d) => d._id);
    const allFiles = trashedDocs.flatMap((d) => d.files);

    await Promise.allSettled(
      allFiles.map((f) =>
        f.deliveryType === "local"
          ? Promise.resolve(deleteLocalDemoFile(f.publicId))
          : deleteCloudinaryAsset(f)
      )
    );
    await SharePack.updateMany(
      { userId: session.userId },
      { $pull: { documentIds: { $in: docIds } } }
    );
    await DocumentItem.deleteMany({ _id: { $in: docIds }, userId: session.userId });

    return NextResponse.json({ ok: true, count: trashedDocs.length });
  } catch (err) {
    return handleRouteError(err);
  }
}
