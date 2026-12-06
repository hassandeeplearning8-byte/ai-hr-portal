export const AUTH_COOKIE_NAME = "auth_token";
const SESSION_DURATION_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export type UserRole = "admin" | "applicant";

export interface SessionPayload {
  sub: string;
  email: string;
  name: string;
  role: UserRole;
  exp: number;
}

function getSigningSecret(): string {
  const explicit = process.env.AUTH_SECRET?.trim();
  if (explicit) return explicit;
  const email = process.env.AUTH_EMAIL ?? "";
  const password = process.env.AUTH_PASSWORD ?? "";
  return `${email}:${password}:ai_hr_portal_session_v2`;
}

async function importHmacKey(): Promise<CryptoKey> {
  const enc = new TextEncoder();
  return crypto.subtle.importKey("raw", enc.encode(getSigningSecret()), { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
    "verify",
  ]);
}

function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(b64url: string): string | null {
  try {
    const padded = b64url.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((b64url.length + 3) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function fromHex(hex: string): Uint8Array<ArrayBuffer> | null {
  if (!/^[0-9a-f]+$/i.test(hex) || hex.length % 2 !== 0) return null;
  const buffer = new ArrayBuffer(hex.length / 2);
  const out = new Uint8Array(buffer);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export async function createSessionToken(user: {
  id: string;
  email: string;
  name: string;
  role: UserRole;
}): Promise<string> {
  const payload: SessionPayload = {
    sub: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    exp: Date.now() + SESSION_DURATION_MS,
  };
  const encodedPayload = toBase64Url(JSON.stringify(payload));
  const key = await importHmacKey();
  const sigBuffer = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(encodedPayload));
  return `${encodedPayload}.${toHex(new Uint8Array(sigBuffer))}`;
}

export async function verifySessionToken(token: string | undefined): Promise<SessionPayload | null> {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;

  const [encodedPayload, sigHex] = parts;
  if (!encodedPayload || !sigHex) return null;

  const sigBytes = fromHex(sigHex);
  if (!sigBytes) return null;

  const key = await importHmacKey();
  const valid = await crypto.subtle.verify("HMAC", key, sigBytes, new TextEncoder().encode(encodedPayload));
  if (!valid) return null;

  const jsonStr = fromBase64Url(encodedPayload);
  if (!jsonStr) return null;

  try {
    const parsed = JSON.parse(jsonStr) as Partial<SessionPayload>;
    if (
      !parsed.sub ||
      !parsed.email ||
      !parsed.name ||
      (parsed.role !== "admin" && parsed.role !== "applicant") ||
      !Number.isFinite(parsed.exp) ||
      Date.now() > Number(parsed.exp)
    ) {
      return null;
    }
    return {
      sub: parsed.sub,
      email: parsed.email,
      name: parsed.name,
      role: parsed.role,
      exp: Number(parsed.exp),
    };
  } catch {
    return null;
  }
}
