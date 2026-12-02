import { NextResponse } from "next/server";
import { handleRouteError, jsonError } from "@/lib/api";
import {
  getSessionUser,
  getUnlockedMemberIds,
  setUnlockedMemberIdsCookie,
} from "@/lib/auth";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(_request: Request, context: RouteContext) {
  try {
    const session = await getSessionUser();
    if (!session) return jsonError("Unauthorized", 401);

    const { id } = await context.params;
    const existing = await getUnlockedMemberIds(session.userId);
    const next = existing.filter((mid) => mid !== id);
    await setUnlockedMemberIdsCookie(session.userId, next);

    return NextResponse.json({ ok: true, unlockedMemberIds: next });
  } catch (err) {
    return handleRouteError(err);
  }
}
