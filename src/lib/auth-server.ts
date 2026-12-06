import { cookies } from "next/headers";

import { AUTH_COOKIE_NAME, type SessionPayload, verifySessionToken } from "@/lib/auth";

export async function getSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(AUTH_COOKIE_NAME)?.value;
  return verifySessionToken(token);
}

export async function isAdminAuthenticated(): Promise<boolean> {
  const session = await getSession();
  return session?.role === "admin";
}
