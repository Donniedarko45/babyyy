import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";

export const SESSION_COOKIE_NAME = "docunest_session";
export const MEMBER_UNLOCK_COOKIE_NAME = "docunest_unlocked_members";
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 days
const MEMBER_UNLOCK_MAX_AGE_SECONDS = 60 * 60 * 6; // 6 hours

export interface SessionPayload {
  userId: string;
  email: string;
}

function getJwtSecret(): Uint8Array {
  const isDemoLocal = !process.env.MONGODB_URI;
  const secret =
    process.env.JWT_SECRET ||
    (process.env.NODE_ENV !== "production" || isDemoLocal
      ? "local-demo-only-secret-set-JWT_SECRET-in-env-local"
      : "");

  if (!secret || secret.length < 16) {
    throw new Error("JWT_SECRET must be set to a random string of at least 16 characters.");
  }
  return new TextEncoder().encode(secret);
}

function shouldUseSecureCookie(): boolean {
  if (process.env.NODE_ENV !== "production") return false;
  if (!process.env.MONGODB_URI) return false;
  if (process.env.NEXT_PUBLIC_APP_URL?.startsWith("http://")) return false;
  return true;
}

export async function hashSecret(plain: string): Promise<string> {
  return bcrypt.hash(plain, 10);
}

export async function verifySecret(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

export async function createSessionToken(payload: SessionPayload): Promise<string> {
  return new SignJWT({ email: payload.email })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(payload.userId)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE_SECONDS}s`)
    .sign(getJwtSecret());
}

export async function verifySessionToken(token: string): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret());
    if (!payload.sub || typeof payload.email !== "string") {
      return null;
    }
    return {
      userId: payload.sub,
      email: payload.email,
    };
  } catch {
    return null;
  }
}

export async function setSessionCookie(token: string): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: shouldUseSecureCookie(),
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    secure: shouldUseSecureCookie(),
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  cookieStore.set(MEMBER_UNLOCK_COOKIE_NAME, "", {
    httpOnly: true,
    secure: shouldUseSecureCookie(),
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}

export async function getSessionUser(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  return verifySessionToken(token);
}

// --- Per-Member PIN Unlock Cookie (signed JWT, strictly scoped to userId) ---

export async function createMemberUnlockToken(
  userId: string,
  memberIds: string[]
): Promise<string> {
  return new SignJWT({ memberIds: Array.from(new Set(memberIds)) })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(`${MEMBER_UNLOCK_MAX_AGE_SECONDS}s`)
    .sign(getJwtSecret());
}

export async function getUnlockedMemberIds(userId: string): Promise<string[]> {
  const cookieStore = await cookies();
  const token = cookieStore.get(MEMBER_UNLOCK_COOKIE_NAME)?.value;
  if (!token) return [];
  try {
    const { payload } = await jwtVerify(token, getJwtSecret());
    if (payload.sub !== userId || !Array.isArray(payload.memberIds)) {
      return [];
    }
    return payload.memberIds.filter((id): id is string => typeof id === "string");
  } catch {
    return [];
  }
}

export async function setUnlockedMemberIdsCookie(
  userId: string,
  memberIds: string[]
): Promise<void> {
  const cookieStore = await cookies();
  const unique = Array.from(new Set(memberIds));
  if (unique.length === 0) {
    cookieStore.set(MEMBER_UNLOCK_COOKIE_NAME, "", {
      httpOnly: true,
      secure: shouldUseSecureCookie(),
      sameSite: "lax",
      path: "/",
      maxAge: 0,
    });
    return;
  }
  const token = await createMemberUnlockToken(userId, unique);
  cookieStore.set(MEMBER_UNLOCK_COOKIE_NAME, token, {
    httpOnly: true,
    secure: shouldUseSecureCookie(),
    sameSite: "lax",
    path: "/",
    maxAge: MEMBER_UNLOCK_MAX_AGE_SECONDS,
  });
}
