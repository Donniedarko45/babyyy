import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { handleRouteError, jsonError } from "@/lib/api";
import { getSessionUser } from "@/lib/auth";
import { demoDb, isLocalDbMode } from "@/lib/demoStore";
import { connectToDatabase } from "@/lib/mongodb";
import { serializeSharePack } from "@/lib/serializers";
import { updateSharePackSchema } from "@/lib/validators";
import { DocumentItem } from "@/models/Document";
import { SharePack } from "@/models/SharePack";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const session = await getSessionUser();
    if (!session) return jsonError("Unauthorized", 401);

    const { id } = await context.params;
    const body = await request.json();
    const parsed = updateSharePackSchema.parse(body);

    if (isLocalDbMode()) {
      const pack = await demoDb.updatePack(session.userId, id, parsed);
      if (!pack) return jsonError("Share pack not found", 404);
      return NextResponse.json({ pack });
    }

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return jsonError("Share pack not found", 404);
    }

    await connectToDatabase();
    const pack = await SharePack.findOne({ _id: id, userId: session.userId });
    if (!pack) return jsonError("Share pack not found", 404);

    if (parsed.name !== undefined) pack.name = parsed.name;
    if (parsed.description !== undefined) pack.description = parsed.description;
    if (parsed.color !== undefined) pack.color = parsed.color;
    if (parsed.documentIds !== undefined) {
      const validIds = parsed.documentIds.filter((docId) =>
        mongoose.Types.ObjectId.isValid(docId)
      );
      const ownedDocs = await DocumentItem.find({
        _id: { $in: validIds },
        userId: session.userId,
        deletedAt: null,
      }).select("_id");
      pack.documentIds = ownedDocs.map((d) => d._id);
    }

    await pack.save();
    return NextResponse.json({ pack: serializeSharePack(pack) });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    const session = await getSessionUser();
    if (!session) return jsonError("Unauthorized", 401);

    const { id } = await context.params;

    if (isLocalDbMode()) {
      const ok = await demoDb.deletePack(session.userId, id);
      if (!ok) return jsonError("Share pack not found", 404);
      return NextResponse.json({ ok: true });
    }

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return jsonError("Share pack not found", 404);
    }

    await connectToDatabase();
    const result = await SharePack.deleteOne({ _id: id, userId: session.userId });
    if (result.deletedCount === 0) {
      return jsonError("Share pack not found", 404);
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleRouteError(err);
  }
}
