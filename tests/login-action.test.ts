import { beforeEach, describe, expect, it, vi } from "vitest";
import { readSessionToken, SESSION_COOKIE, SESSION_MAX_AGE_SECONDS, sessionKeysFromEnv, verifySessionToken } from "@/lib/session";

type CookieOpts = { httpOnly?: boolean; sameSite?: string; secure?: boolean; path?: string; maxAge?: number };
const jar = new Map<string, { value: string; opts: CookieOpts }>();
let clientIp = "10.0.0.1";

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)!.value } : undefined),
    set: (name: string, value: string, opts: CookieOpts) => void jar.set(name, { value, opts }),
    delete: (name: string) => void jar.delete(name),
  }),
  headers: async () => new Headers({ "x-forwarded-for": clientIp }),
}));

// Login reads the Settings row (password set on the Settings page, session epoch).
const settings = { passwordHash: null as string | null, sessionEpoch: 0 };
vi.mock("@/server/settings", () => ({ getSettings: async () => settings }));

Object.assign(process.env, {
  DATABASE_URL: "postgresql://x@localhost/x",
  ADMIN_PASSWORD: "correct horse battery",
  SESSION_SECRET: "s".repeat(40),
});

const { loginAction, signOutAction } = await import("@/server/auth/actions");

/** Next's redirect() throws; return the target URL instead. */
async function redirectTarget(p: Promise<unknown>): Promise<string | null> {
  try {
    await p;
    return null;
  } catch (e) {
    const digest = (e as { digest?: string }).digest ?? "";
    if (!digest.startsWith("NEXT_REDIRECT")) throw e;
    return digest.split(";")[2] ?? null;
  }
}

const form = (password: string, next = "/") => {
  const fd = new FormData();
  fd.set("password", password);
  fd.set("next", next);
  return fd;
};

describe("loginAction", () => {
  beforeEach(() => {
    jar.clear();
    clientIp = `10.0.0.${Math.floor(Math.random() * 250)}`;
  });

  it("rejects a wrong password without setting a cookie", async () => {
    const res = await loginAction({}, form("nope"));
    expect(res.error).toBe("Wrong password.");
    expect(jar.has(SESSION_COOKIE)).toBe(false);
  });

  it("sets a signed httpOnly 30-day cookie and redirects to `next`", async () => {
    const target = await redirectTarget(loginAction({}, form("correct horse battery", "/thehunar-pk/leads?due=1")));
    expect(target).toBe("/thehunar-pk/leads?due=1");

    const cookie = jar.get(SESSION_COOKIE)!;
    expect(cookie.opts).toMatchObject({ httpOnly: true, sameSite: "lax", path: "/", maxAge: SESSION_MAX_AGE_SECONDS });
    expect(await verifySessionToken(cookie.value, sessionKeysFromEnv())).toBe(true);
  });

  it("refuses open redirects", async () => {
    expect(await redirectTarget(loginAction({}, form("correct horse battery", "https://evil.example")))).toBe("/");
  });

  it("locks out after 5 wrong attempts, even for the right password", async () => {
    for (let i = 0; i < 5; i++) expect((await loginAction({}, form("wrong"))).error).toBe("Wrong password.");
    const locked = await loginAction({}, form("correct horse battery"));
    expect(locked.error).toMatch(/Too many attempts/);
    expect(jar.has(SESSION_COOKIE)).toBe(false);
  }, 15_000);

  it("uses the password set on the Settings page instead of ADMIN_PASSWORD, and stamps the epoch", async () => {
    const { hashPassword } = await import("@/server/auth/password");
    settings.passwordHash = await hashPassword("a new password!");
    settings.sessionEpoch = 2;
    try {
      expect((await loginAction({}, form("correct horse battery"))).error).toBe("Wrong password.");
      clientIp = "10.9.9.9";
      expect(await redirectTarget(loginAction({}, form("a new password!")))).toBe("/");
      expect(await readSessionToken(jar.get(SESSION_COOKIE)!.value, sessionKeysFromEnv())).toEqual({ epoch: 2 });
    } finally {
      settings.passwordHash = null;
      settings.sessionEpoch = 0;
    }
  });

  it("sign out deletes the cookie and redirects to /login", async () => {
    await redirectTarget(loginAction({}, form("correct horse battery")));
    expect(jar.has(SESSION_COOKIE)).toBe(true);
    expect(await redirectTarget(signOutAction())).toBe("/login");
    expect(jar.has(SESSION_COOKIE)).toBe(false);
  });
});
