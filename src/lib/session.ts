/**
 * Single-password session tokens, signed with HMAC-SHA256 via Web Crypto so the same
 * code runs in middleware (edge runtime) and on the server (Node).
 *
 * Token: `v1.<expiresAtMs>.<base64url signature>`
 * The signing key mixes SESSION_SECRET with ADMIN_PASSWORD, so changing the password
 * invalidates every existing session.
 */

export const SESSION_COOKIE = "hunar_session";
export const SESSION_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;
/** Recorded as Activity.createdByEmail for actions taken in the app. */
export const ADMIN_ACTOR = "admin";

export type SessionKeys = { secret: string; password: string };

const encoder = new TextEncoder();

function toBase64Url(bytes: ArrayBuffer): string {
  let binary = "";
  for (const b of new Uint8Array(bytes)) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Constant-time string comparison (no early exit on the first mismatch). */
export function safeEqual(a: string, b: string): boolean {
  let diff = a.length ^ b.length;
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

async function sign(payload: string, keys: SessionKeys): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(`${keys.secret}\u0000${keys.password}`),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return toBase64Url(await crypto.subtle.sign("HMAC", key, encoder.encode(payload)));
}

export async function createSessionToken(keys: SessionKeys, now: number = Date.now()): Promise<string> {
  const payload = `v1.${now + SESSION_MAX_AGE_SECONDS * 1000}`;
  return `${payload}.${await sign(payload, keys)}`;
}

export async function verifySessionToken(
  token: string | undefined | null,
  keys: SessionKeys,
  now: number = Date.now(),
): Promise<boolean> {
  if (!token || !keys.secret || !keys.password) return false;
  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== "v1") return false;
  const expiresAt = Number(parts[1]);
  if (!Number.isSafeInteger(expiresAt) || expiresAt <= now) return false;
  const expected = await sign(`v1.${parts[1]}`, keys);
  return safeEqual(parts[2]!, expected);
}

/** Compares a submitted password to ADMIN_PASSWORD without leaking length or prefix timing. */
export async function passwordMatches(input: string, expected: string): Promise<boolean> {
  if (!expected) return false;
  const [a, b] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(input)),
    crypto.subtle.digest("SHA-256", encoder.encode(expected)),
  ]);
  return safeEqual(toBase64Url(a), toBase64Url(b));
}

/** Only same-origin relative paths are allowed as post-login redirects. */
export function safeNextPath(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return "/";
  if (next.startsWith("/login")) return "/";
  return next;
}

/** Reads the session keys from env. Missing values mean "nobody can log in". */
export function sessionKeysFromEnv(env: Record<string, string | undefined> = process.env): SessionKeys {
  return { secret: env.SESSION_SECRET ?? "", password: env.ADMIN_PASSWORD ?? "" };
}
