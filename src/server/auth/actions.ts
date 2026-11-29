"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { safeNextPath } from "@/lib/session";
import { env } from "@/server/env";
import { endSession, startSession } from "@/server/auth/session";
import { checkLoginPassword } from "@/server/auth/password";

export type LoginState = { error?: string };

// Simple brute-force brake (per server process): 5 failures → 60 s lockout per client.
const failures = new Map<string, { count: number; until: number }>();
const MAX_FAILURES = 5;
const LOCKOUT_MS = 60_000;

export async function loginAction(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const e = env();
  if (!e.ADMIN_PASSWORD || !e.SESSION_SECRET) {
    return { error: "Login isn't configured. Set ADMIN_PASSWORD and SESSION_SECRET in .env and restart." };
  }

  const h = await headers();
  const client = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "local";
  const record = failures.get(client);
  if (record && record.until > Date.now()) {
    return { error: "Too many attempts. Try again in a minute." };
  }

  const password = String(formData.get("password") ?? "");
  if (!(await checkLoginPassword(password))) {
    const expired = record && record.until !== 0 && record.until <= Date.now();
    const count = (expired ? 0 : (record?.count ?? 0)) + 1;
    failures.set(client, { count, until: count >= MAX_FAILURES ? Date.now() + LOCKOUT_MS : 0 });
    await new Promise((r) => setTimeout(r, 400)); // slow down guessing
    return { error: "Wrong password." };
  }

  failures.delete(client);
  await startSession();
  redirect(safeNextPath(String(formData.get("next") ?? "/")));
}

export async function signOutAction() {
  await endSession();
  redirect("/login");
}
