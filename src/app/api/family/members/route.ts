import { NextResponse } from "next/server";
import { handleRouteError, jsonError } from "@/lib/api";
import {
  getSessionUser,
  getUnlockedMemberIds,
  hashSecret,
} from "@/lib/auth";
import { demoDb, isLocalDbMode } from "@/lib/demoStore";
import { ensureMongoPrimaryMember } from "@/lib/familyAccess";
import { connectToDatabase } from "@/lib/mongodb";
import { serializeMember } from "@/lib/serializers";
import { createMemberSchema } from "@/lib/validators";
import { User } from "@/models/User";

const MAX_MEMBERS = 15;

export async function GET() {
  try {
    const session = await getSessionUser();
    if (!session) return jsonError("Unauthorized", 401);

    const unlockedMemberIds = await getUnlockedMemberIds(session.userId);

    if (isLocalDbMode()) {
      const user = await demoDb.findUserById(session.userId);
      if (!user) return jsonError("User not found", 404);
      return NextResponse.json({
        members: user.members.map(demoDb.toMemberDTO),
        unlockedMemberIds,
      });
    }

    await connectToDatabase();
    const user = await User.findById(session.userId);
    if (!user) return jsonError("User not found", 404);
    await ensureMongoPrimaryMember(user);

    return NextResponse.json({
      members: user.members.map(serializeMember),
      unlockedMemberIds,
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
    const parsed = createMemberSchema.parse(body);
    const pinHash = parsed.pin ? await hashSecret(parsed.pin) : null;

    if (isLocalDbMode()) {
      const user = await demoDb.findUserById(session.userId);
      if (!user) return jsonError("User not found", 404);
      if (user.members.length >= MAX_MEMBERS) {
        return jsonError(`A family vault can have up to ${MAX_MEMBERS} members.`, 400);
      }
      const created = await demoDb.addMember(session.userId, {
        name: parsed.name,
        relation: parsed.relation,
        avatarColor: parsed.avatarColor,
        pinHash,
      });
      if (!created) return jsonError("Could not add member", 500);
      return NextResponse.json(created, { status: 201 });
    }

    await connectToDatabase();
    const user = await User.findById(session.userId);
    if (!user) return jsonError("User not found", 404);
    await ensureMongoPrimaryMember(user);

    if (user.members.length >= MAX_MEMBERS) {
      return jsonError(`A family vault can have up to ${MAX_MEMBERS} members.`, 400);
    }

    user.members.push({
      name: parsed.name,
      relation: parsed.relation,
      avatarColor: parsed.avatarColor,
      pinHash,
      isPrimary: false,
      createdAt: new Date(),
    } as never);

    await user.save();
    const added = user.members[user.members.length - 1];

    return NextResponse.json(
      {
        member: serializeMember(added),
        members: user.members.map(serializeMember),
      },
      { status: 201 }
    );
  } catch (err) {
    return handleRouteError(err);
  }
}
