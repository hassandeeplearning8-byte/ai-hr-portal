import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

import { AUTH_COOKIE_NAME, verifySessionToken } from "@/lib/auth";

const ADMIN_API_PREFIXES = [
  "/api/candidates",
  "/api/job-description",
  "/api/settings",
  "/api/google-drive",
  "/api/ecommerce",
];

export async function middleware(request: NextRequest) {
  const authToken = request.cookies.get(AUTH_COOKIE_NAME)?.value;
  const { pathname } = request.nextUrl;
  const session = await verifySessionToken(authToken);

  // Admin-only API endpoints (plus non-GET mutations on /api/jobs)
  const isJobsMutation = pathname.startsWith("/api/jobs") && request.method !== "GET";
  if (isJobsMutation || ADMIN_API_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (session.role !== "admin") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    return NextResponse.next();
  }

  // Protect /admin and /dashboard routes: admin role ONLY
  if (pathname.startsWith("/admin") || pathname.startsWith("/dashboard")) {
    if (!session) {
      return NextResponse.redirect(new URL("/login", request.url));
    }
    if (session.role !== "admin") {
      return NextResponse.redirect(new URL("/apply", request.url));
    }
    return NextResponse.next();
  }

  // Protect /apply: must be logged in (redirects to /login where openings are visible + applicant can subscribe)
  if (pathname.startsWith("/apply")) {
    if (!session) {
      return NextResponse.redirect(new URL("/login", request.url));
    }
    return NextResponse.next();
  }

  // Redirect already-authenticated users away from /login to their workspace
  if (pathname === "/login" && session) {
    return NextResponse.redirect(new URL(session.role === "admin" ? "/admin" : "/apply", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/admin/:path*",
    "/dashboard/:path*",
    "/apply/:path*",
    "/login",
    "/api/candidates/:path*",
    "/api/jobs/:path*",
    "/api/job-description/:path*",
    "/api/settings/:path*",
    "/api/google-drive/:path*",
    "/api/ecommerce/:path*",
  ],
};
