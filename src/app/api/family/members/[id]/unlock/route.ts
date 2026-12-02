import { NextResponse } from "next/server";
import { handleRouteError, jsonError } from "@/lib/api";
import {
  getSessionUser,
  getUnlockedMemberIds,
  setUnlockedMemberIdsCookie,
  verifySecret,
} from "@/lib/auth";
import { demoDb, isLocalDbMode } from "@/lib/demoStore";
import { connectToDatabase } from "@/lib/mongodb";
import { pinVerifySchema } from "@/lib/validators";
import { User } from "@/models/User";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const session = await getSessionUser();
    if (!session) return jsonError("Unauthorized", 401);

    const { id } = await context.params;
    const body = await request.json();
    const parsed = pinVerifySchema.parse(body);

    let pinHash: string | null | undefined;
    if (isLocalDbMode()) {
      const user = await demoDb.findUserById(session.userId);
      if (!user) return jsonError("User not found", 404);
      const member = user.members.find((m) => m.id === id);
      if (!member) return jsonError("Family member not found", 404);
      pinHash = member.pinHash;
    } else {
      await connectToDatabase();
      const user = await User.findById(session.userId);
      if (!user) return jsonError("User not found", 404);
      const member = user.members.find((m) => m._id.toString() === id);
      if (!member) return jsonError("Family member not found", 404);
      pinHash = member.pinHash;
    }

    if (!pinHash) {
      return NextResponse.json({
        ok: true,
        unlockedMemberIds: await getUnlockedMemberIds(session.userId),
      });
    }

    const valid = await verifySecret(parsed.pin, pinHash);
    if (!valid) {
      return jsonError("Incorrect Profile PIN. Please try again.", 401);
    }

    const existing = await getUnlockedMemberIds(session.userId);
    const next = Array.from(new Set([...existing, id]));
    await setUnlockedMemberIdsCookie(session.userId, next);

    return NextResponse.json({ ok: true, unlockedMemberIds: next });
  } catch (err) {
    return handleRouteError(err);
  }
}
