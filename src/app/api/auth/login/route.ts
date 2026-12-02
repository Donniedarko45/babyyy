import { NextResponse } from "next/server";
import { handleRouteError, jsonError } from "@/lib/api";
import { createSessionToken, setSessionCookie, verifySecret } from "@/lib/auth";
import { demoDb, isLocalDbMode } from "@/lib/demoStore";
import { ensureMongoPrimaryMember } from "@/lib/familyAccess";
import { connectToDatabase } from "@/lib/mongodb";
import { serializeUser } from "@/lib/serializers";
import { loginSchema } from "@/lib/validators";
import { User } from "@/models/User";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = loginSchema.parse(body);

    if (isLocalDbMode()) {
      const user = await demoDb.findUserByEmail(parsed.email);
      if (!user) {
        return jsonError("Invalid email or password.", 401);
      }
      const valid = await verifySecret(parsed.password, user.passwordHash);
      if (!valid) {
        return jsonError("Invalid email or password.", 401);
      }
      const token = await createSessionToken({ userId: user.id, email: user.email });
      await setSessionCookie(token);
      return NextResponse.json({
        user: demoDb.toUserProfile(user),
        unlockedMemberIds: [],
      });
    }

    await connectToDatabase();

    const user = await User.findOne({ email: parsed.email });
    if (!user) {
      return jsonError("Invalid email or password.", 401);
    }

    const valid = await verifySecret(parsed.password, user.passwordHash);
    if (!valid) {
      return jsonError("Invalid email or password.", 401);
    }

    await ensureMongoPrimaryMember(user);

    const token = await createSessionToken({
      userId: user._id.toString(),
      email: user.email,
    });
    await setSessionCookie(token);

    return NextResponse.json({
      user: serializeUser(user),
      unlockedMemberIds: [],
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
