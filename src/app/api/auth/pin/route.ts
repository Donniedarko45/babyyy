import { NextResponse } from "next/server";
import { handleRouteError, jsonError } from "@/lib/api";
import { getSessionUser, verifySecret } from "@/lib/auth";
import { demoDb, isLocalDbMode } from "@/lib/demoStore";
import { connectToDatabase } from "@/lib/mongodb";
import { pinVerifySchema } from "@/lib/validators";
import { User } from "@/models/User";

export async function POST(request: Request) {
  try {
    const session = await getSessionUser();
    if (!session) {
      return jsonError("Unauthorized", 401);
    }

    const body = await request.json();
    const parsed = pinVerifySchema.parse(body);

    if (isLocalDbMode()) {
      const user = await demoDb.findUserById(session.userId);
      if (!user || !user.pinHash) {
        return jsonError("Quick PIN is not enabled on this account.", 400);
      }
      const valid = await verifySecret(parsed.pin, user.pinHash);
      if (!valid) {
        return jsonError("Incorrect PIN. Please try again.", 401);
      }
      return NextResponse.json({ ok: true });
    }

    await connectToDatabase();
    const user = await User.findById(session.userId);
    if (!user || !user.pinHash) {
      return jsonError("Quick PIN is not enabled on this account.", 400);
    }

    const valid = await verifySecret(parsed.pin, user.pinHash);
    if (!valid) {
      return jsonError("Incorrect PIN. Please try again.", 401);
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleRouteError(err);
  }
}
