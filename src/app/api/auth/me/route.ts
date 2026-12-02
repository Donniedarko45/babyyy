import { NextResponse } from "next/server";
import { handleRouteError } from "@/lib/api";
import {
  clearSessionCookie,
  getSessionUser,
  getUnlockedMemberIds,
} from "@/lib/auth";
import { demoDb, isLocalDbMode } from "@/lib/demoStore";
import { ensureMongoPrimaryMember } from "@/lib/familyAccess";
import { connectToDatabase } from "@/lib/mongodb";
import { serializeUser } from "@/lib/serializers";
import { User } from "@/models/User";

export async function GET() {
  try {
    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json({ user: null, unlockedMemberIds: [] });
    }

    const unlockedMemberIds = await getUnlockedMemberIds(session.userId);

    if (isLocalDbMode()) {
      const user = await demoDb.findUserById(session.userId);
      if (!user) {
        await clearSessionCookie();
        return NextResponse.json({ user: null, unlockedMemberIds: [] });
      }
      return NextResponse.json({
        user: demoDb.toUserProfile(user),
        unlockedMemberIds,
      });
    }

    await connectToDatabase();
    const user = await User.findById(session.userId);
    if (!user) {
      await clearSessionCookie();
      return NextResponse.json({ user: null, unlockedMemberIds: [] });
    }
    await ensureMongoPrimaryMember(user);

    return NextResponse.json({
      user: serializeUser(user),
      unlockedMemberIds,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
