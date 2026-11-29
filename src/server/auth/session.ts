import "server-only";
import { cookies } from "next/headers";
import {
  createSessionToken,
  readSessionToken,
  SESSION_COOKIE,
  SESSION_MAX_AGE_SECONDS,
  sessionKeysFromEnv,
} from "@/lib/session";
import { env } from "@/server/env";
import { getSettings } from "@/server/settings";

function keys() {
  const e = env();
  return sessionKeysFromEnv({ SESSION_SECRET: e.SESSION_SECRET, ADMIN_PASSWORD: e.ADMIN_PASSWORD });
}

/** Valid signature, not expired, and issued after the last password change (epoch). */
export async function hasValidSession(): Promise<boolean> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const session = await readSessionToken(token, keys());
  if (!session) return false;
  return session.epoch === (await getSettings()).sessionEpoch;
}

export async function startSession(epoch?: number): Promise<void> {
  const current = epoch ?? (await getSettings()).sessionEpoch;
  (await cookies()).set(SESSION_COOKIE, await createSessionToken(keys(), Date.now(), current), {
    httpOnly: true,
    sameSite: "lax",
    secure: env().NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
}

export async function endSession(): Promise<void> {
  (await cookies()).delete(SESSION_COOKIE);
}
