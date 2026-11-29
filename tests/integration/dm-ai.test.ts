/**
 * Phase 5: DM tasks and AI helpers against real Postgres, with a fake AI client.
 * Run with `npm run test:integration`.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@prisma/client";
import type { AiClient, AiRequest } from "@/server/ai";

const DB_URL = process.env.TEST_DATABASE_URL;
const TEST_USER = { actor: "admin" };

vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("@/server/auth/guards", async () => {
  const { db } = await import("@/server/db");
  const listWorkspaces = () => db.workspace.findMany({ where: { archived: false }, orderBy: { sortOrder: "asc" } });
  const getWorkspaceContext = async (slug: string) => {
    const workspaces = await listWorkspaces();
    if (slug === "all") return { user: TEST_USER, workspaces, workspace: null, slug };
    const workspace = workspaces.find((w) => w.slug === slug);
    if (!workspace) throw new Error(`unknown workspace ${slug}`);
    return { user: TEST_USER, workspaces, workspace, slug };
  };
  return {
    requireUser: async () => TEST_USER,
    listWorkspaces,
    getWorkspaceContext,
    requireWorkspace: async (slug: string) => {
      const ctx = await getWorkspaceContext(slug);
      if (!ctx.workspace) throw new Error("needs a workspace");
      return ctx;
    },
  };
});

class FakeAi implements AiClient {
  provider = "fake";
  model = "fake-1";
  calls: AiRequest[] = [];
  reply = "Your new fight-night gloves line looks like a great fit for custom grips.";
  async complete(req: AiRequest) {
    this.calls.push(req);
    return this.reply;
  }
}

const DAY = 86_400_000;

describe.skipIf(!DB_URL)("DM tasks + AI (integration)", () => {
  let db: PrismaClient;
  const ai = new FakeAi();
  const WS = "dm-ws";
  let wsId: string;
  let sequenceId: string;

  beforeAll(async () => {
    process.env.SMTP_USER = "thehunar.official@gmail.com";
    ({ db } = await import("@/server/db"));
    const ws = await db.workspace.create({
      data: { handle: "dm.test", slug: WS, name: "DM WS", fromName: "TheHunar", defaultSignature: "TheHunar", sortOrder: 30, dmDailyLimit: 2 },
    });
    wsId = ws.id;
    const tpl = await db.emailTemplate.create({
      data: { workspaceId: wsId, name: "Pricing", category: "QUOTE", subject: "Prices", body: "Gloves are $12/pc, MOQ 50. Samples $40 incl. shipping." },
    });
    const seq = await db.sequence.create({
      data: {
        workspaceId: wsId,
        name: "DM first",
        steps: {
          create: [
            { order: 0, delayDays: 0, channel: "DM_TASK", dmMessage: "Hey {{contactPerson}}!" },
            { order: 1, delayDays: 2, channel: "EMAIL", templateId: tpl.id },
          ],
        },
      },
    });
    sequenceId = seq.id;
  }, 60_000);

  beforeEach(async () => {
    ai.calls = [];
    const { setAiClientForTests } = await import("@/server/ai");
    setAiClientForTests(ai);
    await db.aiGeneration.deleteMany({});
    await db.emailMessage.deleteMany({});
    await db.dmTask.deleteMany({});
    await db.sequenceEnrollment.deleteMany({});
    await db.lead.deleteMany({ where: { workspaceId: wsId } });
  });

  afterAll(async () => {
    const { setAiClientForTests } = await import("@/server/ai");
    setAiClientForTests(null);
  });

  const newLead = (data: Record<string, unknown> = {}) =>
    db.lead.create({
      data: { workspaceId: wsId, businessName: `Gym ${randomUUID().slice(0, 6)}`, instagram: "irongym", contactPerson: "Sam", productInterest: "boxing gloves", ...data },
    });

  async function sequenceTask() {
    const lead = await newLead();
    await db.sequenceEnrollment.create({ data: { leadId: lead.id, sequenceId, status: "ACTIVE", nextRunAt: new Date(Date.now() - 1000) } });
    const { runSequences } = await import("@/features/sequences/runner");
    expect((await runSequences()).dmTasks).toBe(1);
    const task = await db.dmTask.findFirstOrThrow({ where: { leadId: lead.id } });
    return { lead, task };
  }

  it("Mark as sent logs the DM, moves the lead to Messaged, sets the follow-up and advances the sequence", async () => {
    const { lead, task } = await sequenceTask();
    expect(task.message).toBe("Hey Sam!");

    const { markDmSent } = await import("@/features/dm-tasks/actions");
    const before = Date.now();
    expect((await markDmSent(WS, task.id, "Hey Sam! Edited.")).ok).toBe(true);

    const after = await db.lead.findUniqueOrThrow({ where: { id: lead.id }, include: { activities: true } });
    expect(after.status).toBe("MESSAGED");
    expect(after.primaryChannel).toBe("INSTAGRAM_DM");
    expect(after.nextFollowUpAt!.getTime()).toBeGreaterThanOrEqual(before + 3 * DAY - 1000);
    const dm = after.activities.filter((a) => a.type === "DM_SENT");
    expect(dm).toHaveLength(1);
    expect(dm[0]!.content).toBe("Hey Sam! Edited.");

    const e = await db.sequenceEnrollment.findFirstOrThrow({ where: { leadId: lead.id } });
    expect(e.currentStep).toBe(1);
    expect(e.nextRunAt!.getTime()).toBeGreaterThanOrEqual(before + 2 * DAY - 1000);

    // A second click doesn't log twice.
    const again = await markDmSent(WS, task.id);
    expect(again.ok).toBe(false);
    expect(await db.activity.count({ where: { leadId: lead.id, type: "DM_SENT" } })).toBe(1);
  });

  it("Skip advances the sequence without logging a DM; works from the All view", async () => {
    const { lead, task } = await sequenceTask();
    const { skipDmTask } = await import("@/features/dm-tasks/actions");
    expect((await skipDmTask("all", task.id)).ok).toBe(true);
    expect((await db.dmTask.findUniqueOrThrow({ where: { id: task.id } })).status).toBe("SKIPPED");
    expect(await db.activity.count({ where: { leadId: lead.id, type: "DM_SENT" } })).toBe(0);
    expect((await db.lead.findUniqueOrThrow({ where: { id: lead.id } })).status).toBe("NOT_CONTACTED");
    expect((await db.sequenceEnrollment.findFirstOrThrow({ where: { leadId: lead.id } })).currentStep).toBe(1);
  });

  it("manual tasks show up as due; the daily counter counts logged DMs per workspace", async () => {
    const lead = await newLead();
    const { createDmTask, markDmSent } = await import("@/features/dm-tasks/actions");
    const { countDmsToday, listDueDmTasks } = await import("@/features/dm-tasks/queries");
    expect((await createDmTask(WS, lead.id, { message: "Hi there" })).ok).toBe(true);
    const far = new Date(Date.now() + 10 * DAY).toISOString().slice(0, 10);
    expect((await createDmTask(WS, lead.id, { message: "Later", dueDate: far })).ok).toBe(true);

    const ws = await db.workspace.findUniqueOrThrow({ where: { id: wsId } });
    const due = await listDueDmTasks([ws], "UTC");
    expect(due.map((t) => t.message)).toEqual(["Hi there"]);
    expect(due[0]!.vars.contactPerson).toBe("Sam");

    await markDmSent(WS, due[0]!.id, "Hi there");
    expect((await countDmsToday([wsId], "UTC"))[wsId]).toBe(1);
  });

  it("first lines are cached: same input costs once; Try again is a new call; approve saves", async () => {
    const lead = await newLead({ website: "https://irongym.co.uk", notes: "Runs a fight night every month" });
    const { generateFirstLine, approveFirstLines, generateFirstLines } = await import("@/features/ai/actions");
    ai.reply = '"Your monthly fight nights must go through a lot of gloves."\nExtra line';

    const a = await generateFirstLine(WS, lead.id);
    const b = await generateFirstLine(WS, lead.id);
    expect(a.ok && a.data.text).toBe("Your monthly fight nights must go through a lot of gloves.");
    expect(b.ok && b.data.text).toBe(a.ok && a.data.text);
    expect(ai.calls).toHaveLength(1);
    expect(ai.calls[0]!.prompt).toContain("Runs a fight night every month");

    await generateFirstLine(WS, lead.id, 1);
    expect(ai.calls).toHaveLength(2);

    const bulk = await generateFirstLines(WS, [lead.id]);
    expect(bulk.ok && bulk.data[0]!.text).toBeTruthy();
    expect(ai.calls).toHaveLength(2); // cached from the first call

    expect((await approveFirstLines(WS, [{ leadId: lead.id, text: "Edited line." }])).ok).toBe(true);
    expect((await db.lead.findUniqueOrThrow({ where: { id: lead.id } })).personalLine).toBe("Edited line.");
  });

  it("draft reply uses the templates, never sends, and a reply queued from it threads onto the inbound email", async () => {
    const lead = await newLead({ email: "sam@irongym.co.uk" });
    const inbound = await db.emailMessage.create({
      data: {
        leadId: lead.id, direction: "IN", fromEmail: "sam@irongym.co.uk", toEmail: "thehunar.official@gmail.com",
        subject: "Re: boxing gloves", bodyText: "What's your MOQ and can I get a sample?", status: "RECEIVED",
        messageId: "<abc@irongym>", threadId: "<root@hunar>", references: "<root@hunar>",
      },
    });
    ai.reply = "Hi {{contactPerson}},\n\nOur MOQ is 50 pieces and samples are $40.";
    const { draftReply } = await import("@/features/ai/actions");
    const res = await draftReply(WS, inbound.id);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.data.subject).toBe("Re: boxing gloves");
    expect(res.data.body).toMatch(/\{\{signature\}\}$/);
    expect(ai.calls[0]!.prompt).toContain("MOQ 50");
    expect(await db.emailMessage.count({ where: { direction: "OUT" } })).toBe(0);

    const { queueEmail } = await import("@/features/email/actions");
    const q = await queueEmail(WS, lead.id, { subject: res.data.subject, body: res.data.body, idempotencyKey: randomUUID(), replyToEmailId: inbound.id });
    expect(q.ok).toBe(true);
    const out = await db.emailMessage.findFirstOrThrow({ where: { direction: "OUT" } });
    expect(out.inReplyTo).toBe("<abc@irongym>");
    expect(out.references).toBe("<root@hunar> <abc@irongym>");
    expect(out.bodyText).toContain("TheHunar");
    expect(out.bodyText).toContain("reply \"stop\"");
  });

  it("without an API key the AI helpers refuse with a clear message", async () => {
    const { setAiClientForTests, isAiConfigured } = await import("@/server/ai");
    setAiClientForTests(null);
    expect(isAiConfigured()).toBe(false);
    const lead = await newLead();
    const { generateFirstLine } = await import("@/features/ai/actions");
    const res = await generateFirstLine(WS, lead.id);
    expect(res).toEqual({ ok: false, error: "Add an API key in .env to enable AI.", fieldErrors: undefined });
  });
});
