import { NextResponse } from "next/server";
import { handleRouteError, jsonError } from "@/lib/api";
import { getSessionUser, hashSecret, verifySecret } from "@/lib/auth";
import { demoDb, isLocalDbMode } from "@/lib/demoStore";
import { connectToDatabase } from "@/lib/mongodb";
import { serializeUser } from "@/lib/serializers";
import { settingsUpdateSchema } from "@/lib/validators";
import { User } from "@/models/User";

export async function PATCH(request: Request) {
  try {
    const session = await getSessionUser();
    if (!session) {
      return jsonError("Unauthorized", 401);
    }

    const body = await request.json();
    const parsed = settingsUpdateSchema.parse(body);

    if (isLocalDbMode()) {
      const user = await demoDb.findUserById(session.userId);
      if (!user) return jsonError("User not found", 404);

      let nextPinHash: string | null | undefined = undefined;
      if (parsed.newPin !== undefined) {
        if (!parsed.currentPassword) {
          return jsonError(
            "Enter your account password to update or disable your Quick PIN.",
            400
          );
        }
        const ok = await verifySecret(parsed.currentPassword, user.passwordHash);
        if (!ok) {
          return jsonError("Current password is incorrect.", 401);
        }
        nextPinHash = parsed.newPin ? await hashSecret(parsed.newPin) : null;
      }

      const updated = await demoDb.updateUser(session.userId, {
        name: parsed.name,
        privacyBlurDefault: parsed.privacyBlurDefault,
        autoLockMinutes: parsed.autoLockMinutes,
        pinHash: nextPinHash,
      });
      return NextResponse.json({ user: updated });
    }

    await connectToDatabase();
    const user = await User.findById(session.userId);
    if (!user) {
      return jsonError("User not found", 404);
    }

    if (parsed.name !== undefined) {
      user.name = parsed.name;
    }
    if (parsed.privacyBlurDefault !== undefined) {
      user.privacyBlurDefault = parsed.privacyBlurDefault;
    }
    if (parsed.autoLockMinutes !== undefined) {
      user.autoLockMinutes = parsed.autoLockMinutes;
    }

    if (parsed.newPin !== undefined) {
      if (!parsed.currentPassword) {
        return jsonError(
          "Enter your account password to update or disable your Quick PIN.",
          400
        );
      }
      const passwordOk = await verifySecret(
        parsed.currentPassword,
        user.passwordHash
      );
      if (!passwordOk) {
        return jsonError("Current password is incorrect.", 401);
      }
      user.pinHash = parsed.newPin ? await hashSecret(parsed.newPin) : null;
    }

    await user.save();
    return NextResponse.json({ user: serializeUser(user) });
  } catch (err) {
    return handleRouteError(err);
  }
}
