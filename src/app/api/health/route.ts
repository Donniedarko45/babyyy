import { NextResponse } from "next/server";
import { isCloudinaryConfigured } from "@/lib/cloudinary";
import { DEMO_ACCOUNT } from "@/lib/demoStore";
import { isMongoConfigured } from "@/lib/mongodb";

export async function GET() {
  const mongoConfigured = isMongoConfigured();
  const cloudinaryConfigured = isCloudinaryConfigured();
  const demoMode = !mongoConfigured || !cloudinaryConfigured;

  return NextResponse.json({
    ok: true,
    mongoConfigured,
    cloudinaryConfigured,
    demoMode,
    ...(demoMode
      ? {
          demoEmail: DEMO_ACCOUNT.email,
          demoLockedMemberPin: DEMO_ACCOUNT.lockedMemberPin,
        }
      : {}),
  });
}
