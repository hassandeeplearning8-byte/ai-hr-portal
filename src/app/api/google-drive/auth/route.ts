import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import { isAdminAuthenticated } from "@/lib/auth-server";
import { buildGoogleAuthUrl } from "@/lib/google-drive";

import crypto from "node:crypto";

export async function GET(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  try {
    const url = new URL(request.url);
    const redirectUri = `${url.origin}/api/google-drive/callback`;
    const state = crypto.randomBytes(16).toString("hex");

    const cookieStore = await cookies();
    cookieStore.set("google_oauth_state", state, {
      httpOnly: true,
      sameSite: "lax",
      maxAge: 600,
      path: "/",
    });

    const authUrl = buildGoogleAuthUrl(redirectUri, state);
    return NextResponse.redirect(authUrl);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to start Google OAuth.";
    return NextResponse.redirect(new URL(`/admin?drive_error=${encodeURIComponent(message)}`, request.url));
  }
}
