import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import { AUTH_COOKIE_NAME, createSessionToken } from "@/lib/auth";
import { findPortalUserByEmail } from "@/lib/db";
import { verifyPassword } from "@/lib/passwords";

export async function POST(request: Request) {
  try {
    const { email, password } = (await request.json()) as { email?: string; password?: string };
    const cleanEmail = email?.trim().toLowerCase() ?? "";

    if (!cleanEmail || !password) {
      return NextResponse.json({ success: false, message: "Email and password are required." }, { status: 400 });
    }

    const user = await findPortalUserByEmail(cleanEmail);
    if (!user || !verifyPassword(password, user.password_hash)) {
      return NextResponse.json({ success: false, message: "Invalid email or password." }, { status: 401 });
    }

    const token = await createSessionToken({
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    });

    const isHttps = request.url.startsWith("https://") || request.headers.get("x-forwarded-proto") === "https";
    const cookieStore = await cookies();
    cookieStore.set(AUTH_COOKIE_NAME, token, {
      httpOnly: true,
      secure: isHttps,
      sameSite: "lax",
      maxAge: 60 * 60 * 24 * 7, // 7 days
      path: "/",
    });

    const redirectTo = user.role === "admin" ? "/admin" : "/apply";
    return NextResponse.json({
      success: true,
      role: user.role,
      redirectTo,
    });
  } catch (error) {
    console.error("Login error:", error);
    return NextResponse.json({ success: false, message: "Internal server error" }, { status: 500 });
  }
}
