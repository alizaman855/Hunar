import "server-only";
import { cookies } from "next/headers";
import {
  createSessionToken,
  SESSION_COOKIE,
  SESSION_MAX_AGE_SECONDS,
  sessionKeysFromEnv,
  verifySessionToken,
} from "@/lib/session";
import { env } from "@/server/env";

function keys() {
  const e = env();
  return sessionKeysFromEnv({ SESSION_SECRET: e.SESSION_SECRET, ADMIN_PASSWORD: e.ADMIN_PASSWORD });
}

export async function hasValidSession(): Promise<boolean> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return verifySessionToken(token, keys());
}

export async function startSession(): Promise<void> {
  (await cookies()).set(SESSION_COOKIE, await createSessionToken(keys()), {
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
