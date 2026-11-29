/**
 * One-off email sending against real Postgres with a fake provider.
 * Run with `npm run test:integration`.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@prisma/client";
import type { EmailProvider, OutgoingEmail } from "@/server/email/provider";

const DB_URL = process.env.TEST_DATABASE_URL;
const TEST_USER = { actor: "admin" };

vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("@/server/auth/guards", async () => {
  const { db } = await import("@/server/db");
  const listWorkspaces = () => db.workspace.findMany({ where: { archived: false }, orderBy: { sortOrder: "asc" } });
  return {
    requireUser: async () => TEST_USER,
    listWorkspaces,
    requireWorkspace: async (slug: string) => {
      const workspaces = await listWorkspaces();
      const workspace = workspaces.find((w) => w.slug === slug);
      if (!workspace) throw new Error(`unknown workspace ${slug}`);
      return { user: TEST_USER, workspaces, workspace, slug };
    },
  };
});

class FakeProvider implements EmailProvider {
  readonly name = "fake";
  sent: OutgoingEmail[] = [];
  failNext: Error | null = null;
  async send(email: OutgoingEmail) {
    await new Promise((r) => setTimeout(r, 20)); // widen race windows
    if (this.failNext) {
      const e = this.failNext;
      this.failNext = null;
      throw e;
    }
    this.sent.push(email);
    return { messageId: `<${randomUUID()}@fake>` };
  }
}

describe.skipIf(!DB_URL)("email sending (integration)", () => {
  let db: PrismaClient;
  const provider = new FakeProvider();
  const WS = "email-ws";
  let wsId: string;
  let templateId: string;

  /** queueEmail sets scheduledFor = now + 10 s; tests skip the wait by back-dating it. */
  const makeDue = (id: string) => db.emailMessage.update({ where: { id }, data: { scheduledFor: new Date(Date.now() - 1000) } });

  beforeAll(async () => {
    process.env.SMTP_USER = "thehunar.official@gmail.com";
    ({ db } = await import("@/server/db"));
    const { setEmailProviderForTests } = await import("@/server/email");
    setEmailProviderForTests(provider);

    await db.settings.upsert({ where: { id: 1 }, create: { id: 1, dailyEmailLimit: 3 }, update: { dailyEmailLimit: 3 } });
    const ws = await db.workspace.create({
      data: { handle: "email.test", slug: WS, name: "Email WS", fromName: "TheHunar Leather", defaultSignature: "TheHunar Leather\nSialkot", sortOrder: 9 },
    });
    wsId = ws.id;
    const t = await db.emailTemplate.create({
      data: {
        workspaceId: wsId,
        name: "First",
        category: "FIRST_TOUCH",
        subject: "{{productInterest}} for {{businessName}}",
        body: "Hi {{contactPerson}},\n\nWe make {{productInterest}}.\n\n{{signature}}",
      },
    });
    templateId = t.id;
  }, 60_000);

  beforeEach(async () => {
    provider.sent = [];
    // Each test starts with an empty day.
    await db.emailMessage.deleteMany({ where: { workspaceId: wsId } });
  });

  afterAll(async () => {
    const { setEmailProviderForTests } = await import("@/server/email");
    setEmailProviderForTests(null);
  });

  const lead = (data: Partial<{ email: string | null; doNotContact: boolean; emailBounced: boolean; contactPerson: string | null; personalLine: string | null; status: "NOT_CONTACTED" | "QUOTED" }> = {}) =>
    db.lead.create({
      data: {
        workspaceId: wsId,
        businessName: `Lead ${randomUUID().slice(0, 6)}`,
        email: `buyer-${randomUUID().slice(0, 8)}@example.com`,
        contactPerson: "Mike",
        productInterest: "leather jackets",
        ...data,
      },
    });

  const compose = (body = "Hi {{contactPerson}},\n\nWe make {{productInterest}}.\n\n{{signature}}") => ({
    templateId,
    subject: "{{productInterest}} for {{businessName}}",
    body,
    idempotencyKey: randomUUID(),
  });

  it("queue → undo window → send: correct email, then lead side effects", async () => {
    const { queueEmail, sendQueuedEmail } = await import("@/features/email/actions");
    const l = await lead();
    const before = Date.now();

    const queued = await queueEmail(WS, l.id, compose());
    if (!queued.ok) throw new Error(queued.error);
    const scheduled = new Date(queued.data.scheduledFor).getTime();
    expect(scheduled - before).toBeGreaterThanOrEqual(9_000); // 10 s undo window
    expect(provider.sent).toHaveLength(0); // nothing goes out before the window

    const early = await sendQueuedEmail(WS, queued.data.id); // waits out the window (≤ 12 s)
    expect(early.ok && early.data.status).toBe("SENT");
    expect(Date.now()).toBeGreaterThanOrEqual(scheduled);

    expect(provider.sent).toHaveLength(1);
    const mail = provider.sent[0]!;
    expect(mail.from).toEqual({ name: "TheHunar Leather", address: "thehunar.official@gmail.com" });
    expect(mail.replyTo).toBe("thehunar.official@gmail.com");
    expect(mail.to).toBe(l.email);
    expect(mail.subject).toBe(`leather jackets for ${l.businessName}`);
    expect(mail.text).toBe(
      "Hi Mike,\n\nWe make leather jackets.\n\nTheHunar Leather\nSialkot\n\nNot relevant? Just reply \"stop\" and I won't email again.",
    );
    expect(mail.html).not.toMatch(/<img|<a\s/i);
    expect(mail.headers?.["List-Unsubscribe"]).toBe("<mailto:thehunar.official@gmail.com?subject=unsubscribe>");

    const after = await db.lead.findUniqueOrThrow({ where: { id: l.id }, include: { activities: true } });
    expect(after.status).toBe("MESSAGED");
    expect(after.lastContactAt).not.toBeNull();
    expect(after.primaryChannel).toBe("EMAIL");
    expect(after.nextFollowUpAt!.getTime() - after.lastContactAt!.getTime()).toBe(3 * 86_400_000);
    expect(after.activities.map((a) => a.type).sort()).toEqual(["EMAIL_SENT", "STATUS_CHANGE"]);

    const row = await db.emailMessage.findUniqueOrThrow({ where: { id: queued.data.id } });
    expect(row).toMatchObject({ status: "SENT", workspaceId: wsId, isTest: false, attempts: 1 });
    expect(row.messageId).toMatch(/@fake>$/);
  }, 20_000);

  it("double-click: the same compose creates and sends exactly one email", async () => {
    const { queueEmail, sendQueuedEmail } = await import("@/features/email/actions");
    const { dispatchEmail } = await import("@/features/email/send");
    const l = await lead();
    const input = compose();

    const [a, b] = await Promise.all([queueEmail(WS, l.id, input), queueEmail(WS, l.id, input)]);
    if (!a.ok || !b.ok) throw new Error("queue failed");
    expect(a.data.id).toBe(b.data.id);
    expect(await db.emailMessage.count({ where: { leadId: l.id } })).toBe(1);

    await makeDue(a.data.id);
    // Browser timer, "Send now" and the cron all firing at once → still one send.
    const results = await Promise.all([sendQueuedEmail(WS, a.data.id), sendQueuedEmail(WS, a.data.id), dispatchEmail(a.data.id)]);
    const statuses = results.map((r) => ("ok" in r ? (r.ok ? r.data.status : "ERR") : r.status));
    expect(statuses.filter((s) => s === "SENT")).toHaveLength(1);
    expect(provider.sent).toHaveLength(1);
  });

  it("undo cancels before sending; too late once it's sending", async () => {
    const { queueEmail, cancelQueuedEmail } = await import("@/features/email/actions");
    const { dispatchEmail } = await import("@/features/email/send");
    const l = await lead();

    const q = await queueEmail(WS, l.id, compose());
    if (!q.ok) throw new Error(q.error);
    expect((await cancelQueuedEmail(WS, q.data.id)).ok).toBe(true);
    expect(await db.emailMessage.count({ where: { id: q.data.id } })).toBe(0);
    expect((await dispatchEmail(q.data.id)).status).toBe("SKIPPED");
    expect(provider.sent).toHaveLength(0);
    expect((await db.lead.findUniqueOrThrow({ where: { id: l.id } })).status).toBe("NOT_CONTACTED");

    const q2 = await queueEmail(WS, l.id, compose());
    if (!q2.ok) throw new Error(q2.error);
    await makeDue(q2.data.id);
    await dispatchEmail(q2.data.id);
    const late = await cancelQueuedEmail(WS, q2.data.id);
    expect(late.ok).toBe(false);
  });

  it("enforces the daily limit (3) for one-off sends; tests don't count", async () => {
    const { queueEmail, sendTestEmail } = await import("@/features/email/actions");
    const leads = await Promise.all([lead(), lead(), lead(), lead()]);

    const test = await sendTestEmail(WS, { subject: "s", body: "b", templateId, leadId: null });
    expect(test.ok).toBe(true);
    const testRow = await db.emailMessage.findFirstOrThrow({ where: { workspaceId: wsId, isTest: true } });
    expect(testRow).toMatchObject({ status: "SENT", leadId: null, toEmail: "thehunar.official@gmail.com", subject: "[TEST] s" });

    for (const l of leads.slice(0, 3)) expect((await queueEmail(WS, l.id, compose())).ok).toBe(true);
    const fourth = await queueEmail(WS, leads[3]!.id, compose());
    expect(fourth.ok).toBe(false);
    expect(!fourth.ok && fourth.error).toMatch(/Daily limit reached: 3 of 3/);
  });

  it("skips blocked leads with a clear reason", async () => {
    const { queueEmail } = await import("@/features/email/actions");
    const reasons = async (data: Parameters<typeof lead>[0]) => {
      const res = await queueEmail(WS, (await lead(data)).id, compose());
      return res.ok ? "OK" : res.error;
    };
    expect(await reasons({ email: null })).toMatch(/no email address/);
    expect(await reasons({ doNotContact: true })).toMatch(/Do not contact/);
    expect(await reasons({ emailBounced: true })).toMatch(/bounced/);

    const suppressed = await lead();
    await db.suppression.create({ data: { email: suppressed.email!, reason: "UNSUBSCRIBED" } });
    const res = await queueEmail(WS, suppressed.id, compose());
    expect(!res.ok && res.error).toMatch(/suppression list \(unsubscribed\)/);
    expect(await db.emailMessage.count({ where: { workspaceId: wsId } })).toBe(0);
  });

  it("blocks {{personalLine}} when empty, falls back to “there” for contactPerson", async () => {
    const { queueEmail, sendQueuedEmail } = await import("@/features/email/actions");
    const l = await lead({ personalLine: null, contactPerson: null });
    const blocked = await queueEmail(WS, l.id, compose("Hi {{contactPerson}},\n\n{{personalLine}}"));
    expect(!blocked.ok && blocked.error).toMatch(/personalLine/);

    const okRes = await queueEmail(WS, l.id, compose("Hi {{contactPerson}},\n\nThanks."));
    if (!okRes.ok) throw new Error(okRes.error);
    await makeDue(okRes.data.id);
    await sendQueuedEmail(WS, okRes.data.id);
    expect(provider.sent[0]!.text.startsWith("Hi there,")).toBe(true);
  });

  it("re-checks the lead at send time (marked do-not-contact during the undo window)", async () => {
    const { queueEmail } = await import("@/features/email/actions");
    const { dispatchEmail } = await import("@/features/email/send");
    const l = await lead();
    const q = await queueEmail(WS, l.id, compose());
    if (!q.ok) throw new Error(q.error);
    await db.lead.update({ where: { id: l.id }, data: { doNotContact: true } });
    await makeDue(q.data.id);

    const r = await dispatchEmail(q.data.id);
    expect(r.status).toBe("FAILED");
    expect(provider.sent).toHaveLength(0);
    expect((await db.emailMessage.findUniqueOrThrow({ where: { id: q.data.id } })).error).toMatch(/^Not sent: .*Do not contact/);
  });

  it("records provider errors and leaves the lead untouched", async () => {
    const { queueEmail } = await import("@/features/email/actions");
    const { dispatchEmail } = await import("@/features/email/send");
    const { EmailSendError } = await import("@/server/email/provider");
    const l = await lead({ status: "QUOTED" });
    const q = await queueEmail(WS, l.id, compose());
    if (!q.ok) throw new Error(q.error);
    await makeDue(q.data.id);
    provider.failNext = new EmailSendError("Gmail rejected the login. Check SMTP_USER and SMTP_PASS.");

    const r = await dispatchEmail(q.data.id);
    expect(r).toEqual({ status: "FAILED", error: "Gmail rejected the login. Check SMTP_USER and SMTP_PASS." });
    const after = await db.lead.findUniqueOrThrow({ where: { id: l.id }, include: { activities: true } });
    expect(after.status).toBe("QUOTED");
    expect(after.activities).toHaveLength(0);
  });

  it("send-queue cron dispatches due emails left behind by a closed tab", async () => {
    const { queueEmail } = await import("@/features/email/actions");
    const { dispatchDueEmails } = await import("@/features/email/send");
    const [l1, l2] = await Promise.all([lead(), lead()]);
    const q1 = await queueEmail(WS, l1.id, compose());
    const q2 = await queueEmail(WS, l2.id, compose());
    if (!q1.ok || !q2.ok) throw new Error("queue failed");
    await makeDue(q1.data.id); // q2 still inside its undo window

    const summary = await dispatchDueEmails();
    expect(summary).toMatchObject({ due: 1, sent: 1 });
    expect((await db.emailMessage.findUniqueOrThrow({ where: { id: q2.data.id } })).status).toBe("QUEUED");
  });
});
