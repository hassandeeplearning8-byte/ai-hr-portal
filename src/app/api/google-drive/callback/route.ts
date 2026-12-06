import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import { isAdminAuthenticated } from "@/lib/auth-server";
import { exchangeCodeForRefreshToken } from "@/lib/google-drive";

export async function GET(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const error = url.searchParams.get("error");

  if (error) {
    return NextResponse.redirect(new URL(`/admin?drive_error=${encodeURIComponent(error)}`, request.url));
  }

  const cookieStore = await cookies();
  const expectedState = cookieStore.get("google_oauth_state")?.value;
  cookieStore.delete("google_oauth_state");

  if (!code || !state || !expectedState || state !== expectedState) {
    return NextResponse.redirect(
      new URL("/admin?drive_error=Invalid+or+expired+OAuth+state.+Please+try+again.", request.url),
    );
  }

  try {
    const redirectUri = `${url.origin}/api/google-drive/callback`;
    await exchangeCodeForRefreshToken(code, redirectUri);
    return NextResponse.redirect(new URL("/admin?drive=connected", request.url));
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to connect Google Drive.";
    return NextResponse.redirect(new URL(`/admin?drive_error=${encodeURIComponent(message)}`, request.url));
  }
}
