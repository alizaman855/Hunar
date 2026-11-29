/**
 * Sequence runner + send queue against real Postgres with a fake provider.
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
    if (this.failNext) {
      const e = this.failNext;
      this.failNext = null;
      throw e;
    }
    this.sent.push(email);
    return { messageId: `<${randomUUID()}@fake>` };
  }
}

const DAY = 86_400_000;
const MIN = 60_000;

describe.skipIf(!DB_URL)("sequences (integration)", () => {
  let db: PrismaClient;
  const provider = new FakeProvider();
  const WS = "seq-ws";
  let wsId: string;
  let sequenceId: string;
  // A Monday 10:00 London (inside 9–17 for GB leads).
  const T0 = new Date("2026-12-07T10:00:00Z");

  beforeAll(async () => {
    process.env.SMTP_USER = "thehunar.official@gmail.com";
    ({ db } = await import("@/server/db"));
    const { setEmailProviderForTests } = await import("@/server/email");
    setEmailProviderForTests(provider);

    const ws = await db.workspace.create({
      data: { handle: "seq.test", slug: WS, name: "Seq WS", fromName: "TheHunar", defaultSignature: "TheHunar", sortOrder: 20 },
    });
    wsId = ws.id;
    const first = await db.emailTemplate.create({
      data: { workspaceId: wsId, name: "First", category: "FIRST_TOUCH", subject: "{{productInterest}} for {{businessName}}", body: "Hi {{contactPerson}},\n\nFirst.\n\n{{signature}}" },
    });
    const follow = await db.emailTemplate.create({
      data: { workspaceId: wsId, name: "Follow", category: "FOLLOW_UP", subject: "ignored for follow-ups", body: "Hi {{contactPerson}},\n\nBumping this.\n\n{{signature}}" },
    });
    const seq = await db.sequence.create({
      data: {
        workspaceId: wsId,
        name: "Test sequence",
        steps: {
          create: [
            { order: 0, delayDays: 0, channel: "EMAIL", templateId: first.id },
            { order: 1, delayDays: 3, channel: "EMAIL", templateId: follow.id },
            { order: 2, delayDays: 4, channel: "DM_TASK", dmMessage: "Hey {{contactPerson}}, sent you an email!" },
          ],
        },
      },
    });
    sequenceId = seq.id;
  }, 60_000);

  beforeEach(async () => {
    provider.sent = [];
    await db.settings.upsert({
      where: { id: 1 },
      create: { id: 1, dailyEmailLimit: 10, sendWindowStartHour: 9, sendWindowEndHour: 17, minGapMinutes: 2, maxGapMinutes: 6 },
      update: { dailyEmailLimit: 10, sendWindowStartHour: 9, sendWindowEndHour: 17, minGapMinutes: 2, maxGapMinutes: 6 },
    });
    // Clean slate: no queued/sent mail and no enrollments from earlier tests.
    await db.emailMessage.deleteMany({});
    await db.dmTask.deleteMany({});
    await db.sequenceEnrollment.deleteMany({});
    await db.lead.deleteMany({ where: { workspaceId: wsId } });
    await db.suppression.deleteMany({});
  });

  afterAll(async () => {
    const { setEmailProviderForTests } = await import("@/server/email");
    setEmailProviderForTests(null);
  });

  async function enrolledLead(data: Record<string, unknown> = {}, nextRunAt: Date = T0) {
    const lead = await db.lead.create({
      data: {
        workspaceId: wsId,
        businessName: `Lead ${randomUUID().slice(0, 6)}`,
        email: `buyer-${randomUUID().slice(0, 8)}@example.co.uk`,
        contactPerson: "Mike",
        productInterest: "leather jackets",
        country: "GB",
        status: "MESSAGED",
        ...data,
      },
    });
    const enrollment = await db.sequenceEnrollment.create({
      data: { leadId: lead.id, sequenceId, status: "ACTIVE", currentStep: 0, nextRunAt, startedAt: nextRunAt },
    });
    return { lead, enrollment };
  }

  const run = async (now: Date, extra: { dryRun?: boolean; random?: () => number } = {}) => {
    const { runSequences } = await import("@/features/sequences/runner");
    return runSequences({ now, random: () => 0.5, ...extra });
  };
  const sendDue = async (now: Date) => {
    const { dispatchDueEmails } = await import("@/features/email/send");
    return dispatchDueEmails(20, now);
  };

  it("runs the whole sequence with real gaps, threading follow-ups, one step per run", async () => {
    // Sends are stamped with the real clock, so this test times later steps from the
    // actual send and opens the window all day to stay independent of the time of day.
    await db.settings.update({ where: { id: 1 }, data: { sendWindowStartHour: 0, sendWindowEndHour: 24 } });
    // Enrolled 20 days before the scheduler first runs: only step 1 is due, no burst.
    const { lead, enrollment } = await enrolledLead({}, new Date(T0.getTime() - 20 * DAY));

    const r1 = await run(T0);
    expect(r1).toMatchObject({ due: 1, queued: 1 });
    expect(await db.emailMessage.count({ where: { leadId: lead.id } })).toBe(1);
    expect((await run(T0)).due).toBe(0); // in flight → not queued twice

    expect(await sendDue(T0)).toMatchObject({ sent: 1 });
    const first = provider.sent[0]!;
    expect(first.subject).toBe(`leather jackets for ${lead.businessName}`);
    expect(first.headers?.["In-Reply-To"]).toBeUndefined();

    let e = await db.sequenceEnrollment.findUniqueOrThrow({ where: { id: enrollment.id } });
    expect(e.currentStep).toBe(1);
    expect(e.threadId).toMatch(/@fake>$/);
    const sentAt = e.lastStepAt!;
    expect(e.nextRunAt!.getTime() - sentAt.getTime()).toBe(3 * DAY); // gap from the real send

    // Day 2: nothing due. Day 3 (+1 min): follow-up, threaded.
    expect((await run(new Date(sentAt.getTime() + 2 * DAY))).due).toBe(0);
    const day3 = new Date(sentAt.getTime() + 3 * DAY + MIN);
    expect((await run(day3)).queued).toBe(1);
    await sendDue(new Date(day3.getTime() + 10 * MIN));
    const follow = provider.sent[1]!;
    const firstRow = await db.emailMessage.findFirstOrThrow({ where: { leadId: lead.id, sequenceStepId: { not: null } }, orderBy: { createdAt: "asc" } });
    expect(follow.subject).toBe(`Re: ${first.subject}`);
    expect(follow.headers?.["In-Reply-To"]).toBe(firstRow.messageId);
    expect(follow.headers?.References).toBe(firstRow.messageId);
    const followRow = await db.emailMessage.findFirstOrThrow({ where: { leadId: lead.id }, orderBy: { createdAt: "desc" } });
    expect(followRow.threadId).toBe(firstRow.messageId);

    // Step 3 is a DM task, 4 days after the follow-up was sent.
    e = await db.sequenceEnrollment.findUniqueOrThrow({ where: { id: enrollment.id } });
    const day7 = new Date(e.lastStepAt!.getTime() + 4 * DAY + MIN);
    expect((await run(day7)).dmTasks).toBe(1);
    const task = await db.dmTask.findFirstOrThrow({ where: { leadId: lead.id } });
    expect(task.message).toBe("Hey Mike, sent you an email!");
    e = await db.sequenceEnrollment.findUniqueOrThrow({ where: { id: enrollment.id } });
    expect(e.nextRunAt).toBeNull(); // waits for "Mark as sent" (phase 5)
    expect((await run(new Date(day7.getTime() + DAY))).dmTasks).toBe(0);
    expect(await db.dmTask.count({ where: { leadId: lead.id } })).toBe(1);
  });

  it("spaces emails 2–6 minutes apart", async () => {
    await enrolledLead();
    await enrolledLead();
    await enrolledLead();
    await run(T0, { random: () => 0.5 }); // 4-minute gaps
    const slots = (await db.emailMessage.findMany({ where: { status: "QUEUED" }, orderBy: { scheduledFor: "asc" } })).map((m) => m.scheduledFor!.getTime());
    expect(slots).toHaveLength(3);
    expect(slots[0]).toBe(T0.getTime());
    expect(slots[1]! - slots[0]!).toBe(4 * MIN);
    expect(slots[2]! - slots[1]!).toBe(4 * MIN);
    // Only the first is due right now.
    expect(await sendDue(T0)).toMatchObject({ due: 1, sent: 1 });
  });

  it("waits for the sending window in the lead's timezone", async () => {
    const { enrollment } = await enrolledLead({ country: "AU" }); // 10:00 London = 21:00 Sydney
    const r = await run(T0);
    expect(r).toMatchObject({ queued: 0, waitingForWindow: 1 });
    const e = await db.sequenceEnrollment.findUniqueOrThrow({ where: { id: enrollment.id } });
    expect(e.nextRunAt!.toISOString()).toBe("2026-12-07T22:00:00.000Z"); // 09:00 Tue in Sydney
  });

  it("respects the shared daily limit", async () => {
    await db.settings.update({ where: { id: 1 }, data: { dailyEmailLimit: 1 } });
    const a = await enrolledLead();
    const b = await enrolledLead();
    const r = await run(T0);
    expect(r.queued).toBe(1);
    expect(r.dailyLimitReached).toBe(true);
    const waiting = await db.sequenceEnrollment.findFirstOrThrow({ where: { id: { in: [a.enrollment.id, b.enrollment.id] }, nextRunAt: { not: null } } });
    expect(waiting.nextRunAt!.getTime()).toBe(T0.getTime()); // still due, tries again later
  });

  it("stops with a clear reason instead of sending", async () => {
    const dnc = await enrolledLead({ doNotContact: true });
    const bounced = await enrolledLead({ emailBounced: true });
    const replied = await enrolledLead({ status: "REPLIED" });
    const suppressed = await enrolledLead();
    await db.suppression.create({ data: { email: suppressed.lead.email!, reason: "UNSUBSCRIBED" } });

    const r = await run(T0);
    expect(r.queued).toBe(0);
    const get = (id: string) => db.sequenceEnrollment.findUniqueOrThrow({ where: { id } });
    expect(await get(dnc.enrollment.id)).toMatchObject({ status: "STOPPED_MANUAL", stopReason: "Lead is marked Do not contact" });
    expect((await get(bounced.enrollment.id)).stopReason).toMatch(/bounced/);
    expect(await get(replied.enrollment.id)).toMatchObject({ status: "STOPPED_REPLIED", stopReason: "Lead moved to Replied" });
    expect((await get(suppressed.enrollment.id)).stopReason).toMatch(/suppression list/);
  });

  it("pauses when {{personalLine}} is empty, and on send failure", async () => {
    const tpl = await db.emailTemplate.create({
      data: { workspaceId: wsId, name: `PL ${randomUUID().slice(0, 4)}`, category: "FIRST_TOUCH", subject: "Hi", body: "{{personalLine}}" },
    });
    const step0 = await db.sequenceStep.findFirstOrThrow({ where: { sequenceId, order: 0 } });
    const original = step0.templateId;
    await db.sequenceStep.update({ where: { id: step0.id }, data: { templateId: tpl.id } });
    try {
      const { enrollment } = await enrolledLead({ personalLine: null });
      await run(T0);
      expect(await db.sequenceEnrollment.findUniqueOrThrow({ where: { id: enrollment.id } })).toMatchObject({ status: "PAUSED" });
    } finally {
      await db.sequenceStep.update({ where: { id: step0.id }, data: { templateId: original } });
    }

    const { enrollment } = await enrolledLead();
    await run(T0);
    const { EmailSendError } = await import("@/server/email/provider");
    provider.failNext = new EmailSendError("Gmail rejected the login.");
    await sendDue(T0);
    expect(await db.sequenceEnrollment.findUniqueOrThrow({ where: { id: enrollment.id } })).toMatchObject({
      status: "PAUSED",
      stopReason: "Gmail rejected the login.",
      currentStep: 0,
    });
  });

  it("dry run plans without writing anything", async () => {
    const { enrollment } = await enrolledLead();
    const r = await run(T0, { dryRun: true });
    expect(r).toMatchObject({ dryRun: true, queued: 1 });
    expect(r.plan[0]).toMatchObject({ action: "queue-email", step: 1 });
    expect(await db.emailMessage.count()).toBe(0);
    expect((await db.sequenceEnrollment.findUniqueOrThrow({ where: { id: enrollment.id } })).nextRunAt).toEqual(T0);
  });

  it("pause cancels the queued step; resume keeps the gap after the last send; stop ends it", async () => {
    const { pauseEnrollment, resumeEnrollment, stopEnrollmentAction } = await import("@/features/sequences/actions");
    const { enrollment } = await enrolledLead();
    await run(T0);
    expect(await db.emailMessage.count({ where: { enrollmentId: enrollment.id, status: "QUEUED" } })).toBe(1);

    expect((await pauseEnrollment(WS, enrollment.id)).ok).toBe(true);
    expect(await db.emailMessage.count({ where: { enrollmentId: enrollment.id } })).toBe(0);
    expect((await resumeEnrollment(WS, enrollment.id)).ok).toBe(true);
    let e = await db.sequenceEnrollment.findUniqueOrThrow({ where: { id: enrollment.id } });
    expect(e.status).toBe("ACTIVE");
    expect(e.nextRunAt!.getTime()).toBeLessThanOrEqual(Date.now()); // step 1: due now

    // After a send, resume schedules the next step from lastStepAt + gap.
    const lastStepAt = new Date();
    await db.sequenceEnrollment.update({ where: { id: enrollment.id }, data: { currentStep: 1, lastStepAt, status: "PAUSED", nextRunAt: null } });
    await resumeEnrollment(WS, enrollment.id);
    e = await db.sequenceEnrollment.findUniqueOrThrow({ where: { id: enrollment.id } });
    expect(e.nextRunAt!.getTime()).toBe(lastStepAt.getTime() + 3 * DAY);

    expect((await stopEnrollmentAction(WS, enrollment.id)).ok).toBe(true);
    expect((await db.sequenceEnrollment.findUniqueOrThrow({ where: { id: enrollment.id } })).status).toBe("STOPPED_MANUAL");
  });
});
