import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createSessionToken,
  passwordMatches,
  readSessionToken,
  safeNextPath,
  SESSION_COOKIE,
  SESSION_MAX_AGE_SECONDS,
  verifySessionToken,
} from "@/lib/session";
import { middleware } from "@/middleware";

const KEYS = { secret: "s".repeat(40), password: "correct horse battery" };

describe("session tokens", () => {
  it("round-trips a valid token", async () => {
    const token = await createSessionToken(KEYS);
    expect(token).toMatch(/^v2\.\d+\.0\.[A-Za-z0-9_-]+$/);
    expect(await verifySessionToken(token, KEYS)).toBe(true);
  });

  it("carries the session epoch, which can't be altered", async () => {
    const token = await createSessionToken(KEYS, Date.now(), 3);
    expect(await readSessionToken(token, KEYS)).toEqual({ epoch: 3 });
    const [v, exp, , sig] = token.split(".");
    expect(await readSessionToken(`${v}.${exp}.4.${sig}`, KEYS)).toBeNull();
  });

  it("rejects old v1 tokens", async () => {
    expect(await verifySessionToken("v1.99999999999999.abc", KEYS)).toBe(false);
  });

  it("expires after 30 days", async () => {
    const now = Date.UTC(2026, 11, 1);
    const token = await createSessionToken(KEYS, now);
    expect(await verifySessionToken(token, KEYS, now + SESSION_MAX_AGE_SECONDS * 1000 - 1)).toBe(true);
    expect(await verifySessionToken(token, KEYS, now + SESSION_MAX_AGE_SECONDS * 1000)).toBe(false);
  });

  it("rejects tampered tokens", async () => {
    const token = await createSessionToken(KEYS);
    const [v, exp, epoch, sig] = token.split(".");
    expect(await verifySessionToken(`${v}.${Number(exp) + 1_000_000}.${epoch}.${sig}`, KEYS)).toBe(false); // extended expiry
    expect(await verifySessionToken(`${v}.${exp}.${epoch}.${sig!.slice(0, -2)}xx`, KEYS)).toBe(false);
    expect(await verifySessionToken("garbage", KEYS)).toBe(false);
    expect(await verifySessionToken("", KEYS)).toBe(false);
    expect(await verifySessionToken(undefined, KEYS)).toBe(false);
  });

  it("is invalidated by changing the password or the secret", async () => {
    const token = await createSessionToken(KEYS);
    expect(await verifySessionToken(token, { ...KEYS, password: "new password!" })).toBe(false);
    expect(await verifySessionToken(token, { ...KEYS, secret: "t".repeat(40) })).toBe(false);
  });

  it("never validates when keys are missing", async () => {
    const token = await createSessionToken({ secret: "", password: "" });
    expect(await verifySessionToken(token, { secret: "", password: "" })).toBe(false);
  });

  it("compares passwords exactly", async () => {
    expect(await passwordMatches("correct horse battery", KEYS.password)).toBe(true);
    expect(await passwordMatches("correct horse batter", KEYS.password)).toBe(false);
    expect(await passwordMatches("", KEYS.password)).toBe(false);
    expect(await passwordMatches("anything", "")).toBe(false);
  });

  it("only allows same-origin relative redirect targets", () => {
    expect(safeNextPath("/thehunar-pk/leads?status=MESSAGED")).toBe("/thehunar-pk/leads?status=MESSAGED");
    expect(safeNextPath("https://evil.example")).toBe("/");
    expect(safeNextPath("//evil.example")).toBe("/");
    expect(safeNextPath("/\\evil.example")).toBe("/");
    expect(safeNextPath("/login")).toBe("/");
    expect(safeNextPath(undefined)).toBe("/");
  });
});

describe("middleware", () => {
  const saved = { ...process.env };
  beforeAll(() => {
    process.env.SESSION_SECRET = KEYS.secret;
    process.env.ADMIN_PASSWORD = KEYS.password;
  });
  afterAll(() => {
    process.env.SESSION_SECRET = saved.SESSION_SECRET;
    process.env.ADMIN_PASSWORD = saved.ADMIN_PASSWORD;
  });

  const req = (path: string, token?: string) =>
    new NextRequest(`http://localhost:3000${path}`, token ? { headers: { cookie: `${SESSION_COOKIE}=${token}` } } : undefined);

  it("redirects pages to /login with the original path", async () => {
    const res = await middleware(req("/thehunar-pk/leads?due=1"));
    expect(res.status).toBe(307);
    const location = new URL(res.headers.get("location")!);
    expect(location.pathname).toBe("/login");
    expect(location.searchParams.get("next")).toBe("/thehunar-pk/leads?due=1");
  });

  it("returns 401 for API routes without a session", async () => {
    const res = await middleware(req("/api/leads/export"));
    expect(res.status).toBe(401);
  });

  it("lets a valid session through", async () => {
    const token = await createSessionToken(KEYS);
    const res = await middleware(req("/thehunar-pk/leads", token));
    expect(res.headers.get("x-middleware-next")).toBe("1");
  });

  it("rejects a forged cookie", async () => {
    const res = await middleware(req("/thehunar-pk/leads", "v2.99999999999999.0.forged"));
    expect(res.status).toBe(307);
  });

  it("serves /login when signed out and bounces to / when signed in", async () => {
    expect((await middleware(req("/login"))).headers.get("x-middleware-next")).toBe("1");
    const token = await createSessionToken(KEYS);
    const res = await middleware(req("/login", token));
    expect(new URL(res.headers.get("location")!).pathname).toBe("/");
  });
});
