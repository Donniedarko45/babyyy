import { NextResponse } from "next/server";
import { handleRouteError, jsonError } from "@/lib/api";
import {
  getSessionUser,
  getUnlockedMemberIds,
  hashSecret,
  setUnlockedMemberIdsCookie,
  verifySecret,
} from "@/lib/auth";
import { demoDb, isLocalDbMode } from "@/lib/demoStore";
import { connectToDatabase } from "@/lib/mongodb";
import { serializeMember } from "@/lib/serializers";
import { updateMemberSchema } from "@/lib/validators";
import { DocumentItem } from "@/models/Document";
import { User } from "@/models/User";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const session = await getSessionUser();
    if (!session) return jsonError("Unauthorized", 401);

    const { id } = await context.params;
    const body = await request.json();
    const parsed = updateMemberSchema.parse(body);

    if (isLocalDbMode()) {
      const user = await demoDb.findUserById(session.userId);
      if (!user) return jsonError("User not found", 404);
      const member = user.members.find((m) => m.id === id);
      if (!member) return jsonError("Family member not found", 404);

      let nextPinHash: string | null | undefined = undefined;
      if (parsed.newPin !== undefined) {
        if (member.pinHash) {
          if (!parsed.currentSecret) {
            return jsonError(
              "Enter this member's current PIN (or the family account password) to change or remove the PIN.",
              400
            );
          }
          const matchesPin = await verifySecret(parsed.currentSecret, member.pinHash);
          const matchesPass = await verifySecret(parsed.currentSecret, user.passwordHash);
          if (!matchesPin && !matchesPass) {
            return jsonError("Current PIN or family password is incorrect.", 401);
          }
        }
        nextPinHash = parsed.newPin ? await hashSecret(parsed.newPin) : null;
      }

      const result = await demoDb.updateMember(session.userId, id, {
        name: parsed.name,
        relation: parsed.relation,
        avatarColor: parsed.avatarColor,
        pinHash: nextPinHash,
      });
      if (!result) return jsonError("Family member not found", 404);

      const unlocked = await getUnlockedMemberIds(session.userId);
      let nextUnlocked = unlocked;
      if (parsed.newPin === null) {
        nextUnlocked = unlocked.filter((mid) => mid !== id);
        await setUnlockedMemberIdsCookie(session.userId, nextUnlocked);
      } else if (parsed.newPin) {
        // Re-lock on PIN update or keep unlocked? Let's keep unlocked in this session so they can lock with 1 tap.
        nextUnlocked = Array.from(new Set([...unlocked, id]));
        await setUnlockedMemberIdsCookie(session.userId, nextUnlocked);
      }

      return NextResponse.json({ ...result, unlockedMemberIds: nextUnlocked });
    }

    await connectToDatabase();
    const user = await User.findById(session.userId);
    if (!user) return jsonError("User not found", 404);

    const member = user.members.find((m) => m._id.toString() === id);
    if (!member) return jsonError("Family member not found", 404);

    if (parsed.newPin !== undefined) {
      if (member.pinHash) {
        if (!parsed.currentSecret) {
          return jsonError(
            "Enter this member's current PIN (or the family account password) to change or remove the PIN.",
            400
          );
        }
        const matchesPin = await verifySecret(parsed.currentSecret, member.pinHash);
        const matchesPass = await verifySecret(parsed.currentSecret, user.passwordHash);
        if (!matchesPin && !matchesPass) {
          return jsonError("Current PIN or family password is incorrect.", 401);
        }
      }
      member.pinHash = parsed.newPin ? await hashSecret(parsed.newPin) : null;
    }

    if (parsed.name !== undefined) member.name = parsed.name;
    if (parsed.relation !== undefined) member.relation = parsed.relation;
    if (parsed.avatarColor !== undefined) member.avatarColor = parsed.avatarColor;

    await user.save();

    const unlocked = await getUnlockedMemberIds(session.userId);
    let nextUnlocked = unlocked;
    if (parsed.newPin === null) {
      nextUnlocked = unlocked.filter((mid) => mid !== id);
      await setUnlockedMemberIdsCookie(session.userId, nextUnlocked);
    } else if (parsed.newPin) {
      nextUnlocked = Array.from(new Set([...unlocked, id]));
      await setUnlockedMemberIdsCookie(session.userId, nextUnlocked);
    }

    return NextResponse.json({
      member: serializeMember(member),
      members: user.members.map(serializeMember),
      unlockedMemberIds: nextUnlocked,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    const session = await getSessionUser();
    if (!session) return jsonError("Unauthorized", 401);

    const { id } = await context.params;
    const unlocked = await getUnlockedMemberIds(session.userId);

    if (isLocalDbMode()) {
      const user = await demoDb.findUserById(session.userId);
      if (!user) return jsonError("User not found", 404);
      const member = user.members.find((m) => m.id === id);
      if (!member) return jsonError("Family member not found", 404);
      if (member.isPrimary || user.members.length <= 1) {
        return jsonError("The primary family profile cannot be deleted.", 400);
      }
      if (member.pinHash && !unlocked.includes(member.id)) {
        return jsonError("Unlock this member's profile PIN before removing them.", 423);
      }

      const result = await demoDb.removeMember(session.userId, id);
      if (!result) return jsonError("Family member not found", 404);

      const nextUnlocked = unlocked.filter((mid) => mid !== id);
      await setUnlockedMemberIdsCookie(session.userId, nextUnlocked);
      return NextResponse.json({ ok: true, ...result, unlockedMemberIds: nextUnlocked });
    }

    await connectToDatabase();
    const user = await User.findById(session.userId);
    if (!user) return jsonError("User not found", 404);

    const member = user.members.find((m) => m._id.toString() === id);
    if (!member) return jsonError("Family member not found", 404);
    if (member.isPrimary || user.members.length <= 1) {
      return jsonError("The primary family profile cannot be deleted.", 400);
    }
    if (member.pinHash && !unlocked.includes(id)) {
      return jsonError("Unlock this member's profile PIN before removing them.", 423);
    }

    user.members = user.members.filter((m) => m._id.toString() !== id);
    await user.save();

    const updateRes = await DocumentItem.updateMany(
      { userId: session.userId, memberId: id },
      { $set: { memberId: null } }
    );

    const nextUnlocked = unlocked.filter((mid) => mid !== id);
    await setUnlockedMemberIdsCookie(session.userId, nextUnlocked);

    return NextResponse.json({
      ok: true,
      members: user.members.map(serializeMember),
      reassignedCount: updateRes.modifiedCount,
      unlockedMemberIds: nextUnlocked,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
