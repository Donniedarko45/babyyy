import { NextResponse } from "next/server";
import { ZodError } from "zod";

export function jsonError(message: string, status = 400, details?: unknown) {
  return NextResponse.json(
    {
      error: message,
      ...(details ? { details } : {}),
    },
    { status }
  );
}

export function handleRouteError(err: unknown) {
  if (err instanceof ZodError) {
    const first = err.issues[0];
    return jsonError(first?.message || "Invalid request data", 400, err.issues);
  }
  if (err instanceof Error) {
    if (err.message.includes("MONGODB_URI") || err.message.includes("Cloudinary")) {
      return jsonError(err.message, 503);
    }
    return jsonError(err.message, 500);
  }
  return jsonError("Something went wrong", 500);
}
