/**
 * Phase 9: settings page actions against real Postgres.
 * Run with `npm run test:integration`.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@prisma/client";

const DB_URL = process.env.TEST_DATABASE_URL;
const jar = new Map<string, string>();

vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)! } : undefined),
    set: (name: string, value: string) => void jar.set(name, value),
    delete: (name: string) => void jar.delete(name),
  }),
  headers: async () => new Headers(),
}));
vi.mock("@/server/auth/guards", () => ({ requireUser: async () => ({ actor: "admin" }) }));

describe.skipIf(!DB_URL)("settings (integration)", () => {
  let db: PrismaClient;
  const sending = { dailyEmailLimit: 40, sendWindowStartHour: 9, sendWindowEndHour: 17, minGapMinutes: 2, maxGapMinutes: 6, warmupMode: false, warmupStartVolume: 10, warmupWeeklyIncrement: 5, dryRun: false };

  beforeAll(async () => {
    process.env.ADMIN_PASSWORD = "correct horse battery";
    process.env.SESSION_SECRET = "s".repeat(40);
    process.env.CRON_SECRET = "c".repeat(40); // env() is read once, so set everything first
    ({ db } = await import("@/server/db"));
    await db.settings.upsert({ where: { id: 1 }, create: { id: 1 }, update: { passwordHash: null, sessionEpoch: 0 } });
  }, 60_000);

  afterAll(async () => {
    await db.settings.update({ where: { id: 1 }, data: { passwordHash: null, sessionEpoch: 0, dryRun: false, warmupMode: false, warmupStartedAt: null, dailyEmailLimit: 30 } });
  });

  it("sending settings validate, and warm-up is stamped when switched on", async () => {
    const { saveSendingSettings } = await import("@/features/settings/actions");
    expect((await saveSendingSettings({ ...sending, sendWindowStartHour: 18 })).ok).toBe(false);
    expect((await saveSendingSettings({ ...sending, minGapMinutes: 10 })).ok).toBe(false);

    expect((await saveSendingSettings({ ...sending, warmupMode: true })).ok).toBe(true);
    const first = await db.settings.findUniqueOrThrow({ where: { id: 1 } });
    expect(first.dailyEmailLimit).toBe(40);
    expect(first.warmupStartedAt).not.toBeNull();
    await saveSendingSettings({ ...sending, warmupMode: true, warmupStartVolume: 12 });
    expect((await db.settings.findUniqueOrThrow({ where: { id: 1 } })).warmupStartedAt!.getTime()).toBe(first.warmupStartedAt!.getTime());
    await saveSendingSettings(sending);
    expect((await db.settings.findUniqueOrThrow({ where: { id: 1 } })).warmupStartedAt).toBeNull();
  });

  it("business settings: WhatsApp normalized, rate saved, unsubscribe line required", async () => {
    const { saveBusinessSettings } = await import("@/features/settings/actions");
    expect((await saveBusinessSettings({ usdToPkrRate: 285.5, businessWhatsapp: "0300 1234567", unsubscribeText: "Reply stop to opt out." })).ok).toBe(true);
    const s = await db.settings.findUniqueOrThrow({ where: { id: 1 } });
    expect(s.businessWhatsapp).toBe("+923001234567");
    expect(Number(s.usdToPkrRate)).toBe(285.5);
    expect((await saveBusinessSettings({ usdToPkrRate: 280, businessWhatsapp: "", unsubscribeText: "" })).ok).toBe(false);
    await saveBusinessSettings({ usdToPkrRate: 280, businessWhatsapp: "", unsubscribeText: "Not relevant? Just reply \"stop\" and I won't email again." });
  });

  it("per-workspace From name, signature and DM limit", async () => {
    const { saveWorkspaceSettings } = await import("@/features/settings/actions");
    const ws = await db.workspace.create({ data: { handle: "settings.test", slug: "settings-ws", name: "S", sortOrder: 70 } });
    expect((await saveWorkspaceSettings(ws.id, { fromName: "TheHunar", defaultSignature: "TheHunar\nSialkot", dmDailyLimit: 25 })).ok).toBe(true);
    expect(await db.workspace.findUniqueOrThrow({ where: { id: ws.id } })).toMatchObject({ fromName: "TheHunar", defaultSignature: "TheHunar\nSialkot", dmDailyLimit: 25 });
    expect((await saveWorkspaceSettings(ws.id, { fromName: "", defaultSignature: "", dmDailyLimit: 25 })).ok).toBe(false);
  });

  it("changing the password signs out other sessions but keeps this one", async () => {
    const { startSession, hasValidSession } = await import("@/server/auth/session");
    const { changePassword } = await import("@/features/settings/actions");
    const { SESSION_COOKIE } = await import("@/lib/session");
    await startSession();
    const otherBrowser = jar.get(SESSION_COOKIE)!;
    expect(await hasValidSession()).toBe(true);

    expect((await changePassword({ current: "wrong", next: "a new password!", confirm: "a new password!" })).ok).toBe(false);
    expect((await changePassword({ current: "correct horse battery", next: "a new password!", confirm: "different" })).ok).toBe(false);
    expect((await changePassword({ current: "correct horse battery", next: "a new password!", confirm: "a new password!" })).ok).toBe(true);

    expect(await hasValidSession()).toBe(true); // this browser got a fresh cookie
    jar.set(SESSION_COOKIE, otherBrowser);
    expect(await hasValidSession()).toBe(false);

    const { checkLoginPassword } = await import("@/server/auth/password");
    expect(await checkLoginPassword("a new password!")).toBe(true);
    expect(await checkLoginPassword("correct horse battery")).toBe(false);
  });

  it("the dry-run switch makes cron jobs plan only", async () => {
    await db.settings.update({ where: { id: 1 }, data: { dryRun: true } });
    const { handleCron } = await import("@/server/cron/run");
    let seen: boolean | null = null;
    const res = await handleCron(new Request("http://x/api/cron/run-sequences", { method: "POST", headers: { authorization: `Bearer ${"c".repeat(40)}` } }), "run-sequences", async ({ dryRun }) => {
      seen = dryRun;
      return {};
    });
    expect(res.status).toBe(200);
    expect(seen).toBe(true);
  });
});
