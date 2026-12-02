import { NextResponse } from "next/server";
import { handleRouteError, jsonError } from "@/lib/api";
import { createSessionToken, hashSecret, setSessionCookie } from "@/lib/auth";
import { demoDb, isLocalDbMode } from "@/lib/demoStore";
import { connectToDatabase } from "@/lib/mongodb";
import { serializeUser } from "@/lib/serializers";
import { registerSchema } from "@/lib/validators";
import { User } from "@/models/User";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = registerSchema.parse(body);

    const passwordHash = await hashSecret(parsed.password);
    const pinHash = parsed.pin ? await hashSecret(parsed.pin) : null;

    if (isLocalDbMode()) {
      const existing = await demoDb.findUserByEmail(parsed.email);
      if (existing) {
        return jsonError(
          "An account with this email already exists. Try signing in instead.",
          409
        );
      }
      const user = await demoDb.createUser({
        name: parsed.name,
        email: parsed.email,
        passwordHash,
        pinHash,
      });
      const token = await createSessionToken({ userId: user.id, email: user.email });
      await setSessionCookie(token);
      return NextResponse.json({ user, unlockedMemberIds: [] }, { status: 201 });
    }

    await connectToDatabase();

    const existing = await User.findOne({ email: parsed.email });
    if (existing) {
      return jsonError(
        "An account with this email already exists. Try signing in instead.",
        409
      );
    }

    const user = await User.create({
      name: parsed.name,
      email: parsed.email,
      passwordHash,
      pinHash,
      privacyBlurDefault: true,
      autoLockMinutes: 5,
      customTypes: [],
      members: [
        {
          name: parsed.name,
          relation: "Self",
          avatarColor: "emerald",
          pinHash: null,
          isPrimary: true,
          createdAt: new Date(),
        },
      ],
    });

    const token = await createSessionToken({
      userId: user._id.toString(),
      email: user.email,
    });
    await setSessionCookie(token);

    return NextResponse.json(
      { user: serializeUser(user), unlockedMemberIds: [] },
      { status: 201 }
    );
  } catch (err) {
    return handleRouteError(err);
  }
}
