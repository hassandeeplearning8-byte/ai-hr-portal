import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import { AUTH_COOKIE_NAME, createSessionToken } from "@/lib/auth";
import { createApplicantUser, findPortalUserByEmail } from "@/lib/db";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      name?: string;
      email?: string;
      password?: string;
    };

    const name = body.name?.trim() ?? "";
    const email = body.email?.trim().toLowerCase() ?? "";
    const password = body.password ?? "";

    if (name.length < 2) {
      return NextResponse.json({ success: false, message: "Please enter your full name." }, { status: 400 });
    }

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ success: false, message: "Please enter a valid email address." }, { status: 400 });
    }

    if (password.length < 6) {
      return NextResponse.json(
        { success: false, message: "Password must be at least 6 characters long." },
        { status: 400 },
      );
    }

    // Check existing account (including the single admin account)
    const existing = await findPortalUserByEmail(email);
    if (existing) {
      return NextResponse.json(
        { success: false, message: "An account with this email already exists. Please sign in instead." },
        { status: 409 },
      );
    }

    // Strictly creates an 'applicant' account — admin registration is impossible
    const applicant = await createApplicantUser({ name, email, password });

    const token = await createSessionToken({
      id: applicant.id,
      email: applicant.email,
      name: applicant.name,
      role: "applicant",
    });

    const isHttps = request.url.startsWith("https://") || request.headers.get("x-forwarded-proto") === "https";
    const cookieStore = await cookies();
    cookieStore.set(AUTH_COOKIE_NAME, token, {
      httpOnly: true,
      secure: isHttps,
      sameSite: "lax",
      maxAge: 60 * 60 * 24 * 7,
      path: "/",
    });

    return NextResponse.json(
      {
        success: true,
        role: "applicant",
        redirectTo: "/apply",
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("Applicant registration error:", error);
    return NextResponse.json({ success: false, message: "Unable to create applicant account." }, { status: 500 });
  }
}
