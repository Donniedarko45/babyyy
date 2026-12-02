import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { handleRouteError, jsonError } from "@/lib/api";
import { getSessionUser } from "@/lib/auth";
import { demoDb, isLocalDbMode } from "@/lib/demoStore";
import { connectToDatabase } from "@/lib/mongodb";
import { serializeSharePack } from "@/lib/serializers";
import { createSharePackSchema } from "@/lib/validators";
import { DocumentItem } from "@/models/Document";
import { SharePack } from "@/models/SharePack";

export async function GET() {
  try {
    const session = await getSessionUser();
    if (!session) return jsonError("Unauthorized", 401);

    if (isLocalDbMode()) {
      const packs = await demoDb.listPacks(session.userId);
      return NextResponse.json({ packs });
    }

    await connectToDatabase();
    const packs = await SharePack.find({ userId: session.userId }).sort({
      updatedAt: -1,
    });
    return NextResponse.json({ packs: packs.map(serializeSharePack) });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(request: Request) {
  try {
    const session = await getSessionUser();
    if (!session) return jsonError("Unauthorized", 401);

    const body = await request.json();
    const parsed = createSharePackSchema.parse(body);

    if (isLocalDbMode()) {
      const pack = await demoDb.createPack(session.userId, parsed);
      return NextResponse.json({ pack }, { status: 201 });
    }

    await connectToDatabase();

    const validIds = parsed.documentIds.filter((id) =>
      mongoose.Types.ObjectId.isValid(id)
    );
    const ownedDocs = await DocumentItem.find({
      _id: { $in: validIds },
      userId: session.userId,
      deletedAt: null,
    }).select("_id");

    const pack = await SharePack.create({
      userId: session.userId,
      name: parsed.name,
      description: parsed.description,
      color: parsed.color,
      documentIds: ownedDocs.map((d) => d._id),
    });

    return NextResponse.json({ pack: serializeSharePack(pack) }, { status: 201 });
  } catch (err) {
    return handleRouteError(err);
  }
}
