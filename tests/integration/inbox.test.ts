/**
 * Reply detection against real Postgres, using a fake inbox (raw RFC 822 messages
 * parsed by the real parser). Run with `npm run test:integration`.
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@prisma/client";
import type { Cursor, FetchResult, InboxSource } from "@/server/inbox/source";

const DB_URL = process.env.TEST_DATABASE_URL;
const TEST_USER = { actor: "admin" };
const OUR = "thehunar.official@gmail.com";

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

/** In-memory IMAP stand-in: returns messages with uid > cursor.lastUid. */
class FakeInbox implements InboxSource {
  messages: { uid: number; raw: string }[] = [];
  calls: Cursor[] = [];
  async fetchNew(cursor: Cursor): Promise<FetchResult> {
    this.calls.push(cursor);
    const { parseRaw } = await import("@/server/inbox/source");
    const fresh = cursor.uidValidity !== 1n;
    const list = this.messages.filter((m) => fresh || m.uid > cursor.lastUid);
    return { uidValidity: 1n, messages: await Promise.all(list.map(async (m) => ({ uid: m.uid, mail: await parseRaw(m.raw) }))) };
  }
}

const raw = (h: Record<string, string>, body: string) =>
  [...Object.entries(h).map(([k, v]) => `${k}: ${v}`), "Date: Tue, 08 Dec 2026 10:00:00 +0000", "Content-Type: text/plain; charset=utf-8", "", body].join("\r\n");

describe.skipIf(!DB_URL)("reply detection (integration)", () => {
  let db: PrismaClient;
  let wsId: string;
  const inbox = new FakeInbox();

  beforeAll(async () => {
    process.env.SMTP_USER = OUR;
    ({ db } = await import("@/server/db"));
    const ws = await db.workspace.create({ data: { handle: "inbox.test", slug: "inbox-ws", name: "Inbox WS", sortOrder: 30 } });
    wsId = ws.id;
  }, 60_000);

  beforeEach(async () => {
    inbox.messages = [];
    inbox.calls = [];
    await db.inboxCursor.deleteMany({});
    await db.emailMessage.deleteMany({});
    await db.sequenceEnrollment.deleteMany({});
    await db.suppression.deleteMany({});
    await db.lead.deleteMany({ where: { workspaceId: wsId } });
    await db.sequence.deleteMany({ where: { workspaceId: wsId } });
  });

  /** A lead we've emailed (SENT, with Message-ID) and enrolled in a running sequence. */
  async function contactedLead(email: string, messageId: string) {
    const lead = await db.lead.create({ data: { workspaceId: wsId, businessName: `Biz ${email}`, email, status: "MESSAGED" } });
    const seq = await db.sequence.create({ data: { workspaceId: wsId, name: `S ${email}`, steps: { create: [{ order: 0, delayDays: 0, channel: "EMAIL" }, { order: 1, delayDays: 3, channel: "EMAIL" }] } } });
    const enrollment = await db.sequenceEnrollment.create({ data: { leadId: lead.id, sequenceId: seq.id, status: "ACTIVE", currentStep: 1, nextRunAt: new Date(Date.now() + 86_400_000) } });
    await db.emailMessage.create({
      data: { leadId: lead.id, workspaceId: wsId, enrollmentId: enrollment.id, direction: "OUT", fromEmail: OUR, toEmail: email, subject: "Leather jackets", bodyText: "x", status: "SENT", sentAt: new Date(), messageId, threadId: messageId },
    });
    // A follow-up already queued for later — must be cancelled by a reply.
    await db.emailMessage.create({
      data: { leadId: lead.id, workspaceId: wsId, enrollmentId: enrollment.id, direction: "OUT", fromEmail: OUR, toEmail: email, subject: "Re: Leather jackets", bodyText: "y", status: "QUEUED", scheduledFor: new Date(Date.now() + 3_600_000) },
    });
    return { lead, enrollment };
  }

  const poll = async (opts: { dryRun?: boolean } = {}) => {
    const { pollInbox } = await import("@/server/inbox/process");
    return pollInbox(inbox, opts);
  };

  it("matches a reply by thread: REPLIED, EMAIL_REPLY, sequence stopped, queued follow-up cancelled", async () => {
    const { lead, enrollment } = await contactedLead("mike@northside.com", "<out-1@gmail.com>");
    inbox.messages.push({
      uid: 1,
      raw: raw(
        // Different sender address (a colleague) → only the thread can match it.
        { From: "Sarah <sarah@northside-group.com>", To: OUR, Subject: "Re: Leather jackets", "Message-ID": "<in-1@northside>", "In-Reply-To": "<out-1@gmail.com>", References: "<out-1@gmail.com>" },
        "Yes, please send the price list.\n\nOn Mon, TheHunar wrote:\n> Reply stop to opt out",
      ),
    });

    const s = await poll();
    expect(s).toMatchObject({ fetched: 1, replies: 1, optOuts: 0 });

    const after = await db.lead.findUniqueOrThrow({ where: { id: lead.id }, include: { activities: true } });
    expect(after.status).toBe("REPLIED");
    expect(after.doNotContact).toBe(false);
    const reply = after.activities.find((a) => a.type === "EMAIL_REPLY");
    expect(reply?.content).toBe("Yes, please send the price list.");
    expect(await db.sequenceEnrollment.findUniqueOrThrow({ where: { id: enrollment.id } })).toMatchObject({ status: "STOPPED_REPLIED", nextRunAt: null });
    expect(await db.emailMessage.count({ where: { leadId: lead.id, status: "QUEUED" } })).toBe(0);

    const saved = await db.emailMessage.findFirstOrThrow({ where: { direction: "IN", leadId: lead.id } });
    expect(saved).toMatchObject({ status: "RECEIVED", threadId: "<out-1@gmail.com>", readAt: null, workspaceId: wsId });

    const { unreadReplies } = await import("@/features/inbox/queries");
    expect((await unreadReplies([wsId])).total).toBe(1);

    // Next poll: cursor moved past uid 1, nothing reprocessed.
    const again = await poll();
    expect(again.fetched).toBe(0);
    expect(inbox.calls.at(-1)).toEqual({ uidValidity: 1n, lastUid: 1 });
  });

  it("falls back to matching by sender address", async () => {
    const { lead } = await contactedLead("james@ironfist.co.uk", "<out-2@gmail.com>");
    inbox.messages.push({ uid: 5, raw: raw({ From: "james@ironfist.co.uk", To: OUR, Subject: "Question", "Message-ID": "<in-2@x>" }, "Do you do 16oz?") });
    expect(await poll()).toMatchObject({ replies: 1 });
    expect((await db.lead.findUniqueOrThrow({ where: { id: lead.id } })).status).toBe("REPLIED");
  });

  it("opt-out replies → suppression + do-not-contact + sequence stopped", async () => {
    const { lead, enrollment } = await contactedLead("ahmed@sharpedge.ae", "<out-3@gmail.com>");
    inbox.messages.push({
      uid: 1,
      raw: raw({ From: "ahmed@sharpedge.ae", To: OUR, Subject: "Re: Leather jackets", "Message-ID": "<in-3@x>", "In-Reply-To": "<out-3@gmail.com>" }, "Please remove me from your list."),
    });
    expect(await poll()).toMatchObject({ replies: 1, optOuts: 1 });
    const after = await db.lead.findUniqueOrThrow({ where: { id: lead.id } });
    expect(after).toMatchObject({ doNotContact: true, status: "REPLIED" });
    expect(after.unsubscribedAt).not.toBeNull();
    expect(await db.suppression.findUnique({ where: { email: "ahmed@sharpedge.ae" } })).toMatchObject({ reason: "UNSUBSCRIBED", leadId: lead.id });
    expect((await db.sequenceEnrollment.findUniqueOrThrow({ where: { id: enrollment.id } })).stopReason).toBe("Replied asking to stop");
  });

  it("bounces → email BOUNCED, lead flagged, sequence stopped", async () => {
    const { lead, enrollment } = await contactedLead("nobody@deadbrand.com", "<out-4@gmail.com>");
    inbox.messages.push({
      uid: 1,
      raw: raw(
        { From: "Mail Delivery Subsystem <mailer-daemon@googlemail.com>", To: OUR, Subject: "Delivery Status Notification (Failure)", "Message-ID": "<dsn-4@google>", "X-Failed-Recipients": "nobody@deadbrand.com" },
        "Your message wasn't delivered to nobody@deadbrand.com because the address couldn't be found.",
      ),
    });
    expect(await poll()).toMatchObject({ bounces: 1, replies: 0 });
    const sent = await db.emailMessage.findFirstOrThrow({ where: { messageId: "<out-4@gmail.com>" } });
    expect(sent.status).toBe("BOUNCED");
    expect(sent.error).toMatch(/^Bounced/);
    expect((await db.lead.findUniqueOrThrow({ where: { id: lead.id } })).emailBounced).toBe(true);
    expect(await db.sequenceEnrollment.findUniqueOrThrow({ where: { id: enrollment.id } })).toMatchObject({ status: "STOPPED_MANUAL", stopReason: "Email bounced" });
    expect(await db.emailMessage.count({ where: { direction: "IN" } })).toBe(0); // the DSN itself isn't stored
  });

  it("unmatched personal mail → Unassigned; newsletters, our own mail and duplicates are skipped", async () => {
    inbox.messages.push(
      { uid: 1, raw: raw({ From: "New Buyer <buyer@coolgym.com>", To: OUR, Subject: "Saw your page", "Message-ID": "<u-1@x>" }, "Do you make MMA gloves?") },
      { uid: 2, raw: raw({ From: "news@brand.com", To: OUR, Subject: "Weekly deals", "Message-ID": "<u-2@x>", "List-Unsubscribe": "<mailto:u@brand.com>" }, "Sale!") },
      { uid: 3, raw: raw({ From: OUR, To: OUR, Subject: "[TEST] hi", "Message-ID": "<u-3@x>" }, "test") },
    );
    const s = await poll();
    expect(s).toMatchObject({ unassigned: 1, skipped: { bulk: 1, "own-mail": 1 } });

    const { listUnassigned, unassignedCount } = await import("@/features/inbox/queries");
    expect(await unassignedCount()).toBe(1);
    const [row] = await listUnassigned(false);
    expect(row).toMatchObject({ fromEmail: "buyer@coolgym.com", subject: "Saw your page" });

    // Same message again with a new uid (e.g. re-labelled) → duplicate, not stored twice.
    inbox.messages.push({ uid: 4, raw: inbox.messages[0]!.raw });
    expect((await poll()).skipped).toMatchObject({ duplicate: 1 });
    expect(await unassignedCount()).toBe(1);
  });

  it("auto-replies are kept on the lead but don't count as a reply", async () => {
    const { lead, enrollment } = await contactedLead("away@brand.com", "<out-5@gmail.com>");
    inbox.messages.push({
      uid: 1,
      raw: raw({ From: "away@brand.com", To: OUR, Subject: "Out of office", "Message-ID": "<in-5@x>", "In-Reply-To": "<out-5@gmail.com>", "Auto-Submitted": "auto-replied" }, "Back Monday."),
    });
    expect(await poll()).toMatchObject({ autoReplies: 1, replies: 0 });
    expect((await db.lead.findUniqueOrThrow({ where: { id: lead.id } })).status).toBe("MESSAGED");
    expect((await db.sequenceEnrollment.findUniqueOrThrow({ where: { id: enrollment.id } })).status).toBe("ACTIVE");
    expect((await db.emailMessage.findFirstOrThrow({ where: { direction: "IN" } })).readAt).not.toBeNull();
  });

  it("dry run classifies but writes nothing and keeps the cursor", async () => {
    const { lead } = await contactedLead("dry@run.com", "<out-6@gmail.com>");
    inbox.messages.push({ uid: 9, raw: raw({ From: "dry@run.com", To: OUR, Subject: "Re", "Message-ID": "<in-6@x>", "In-Reply-To": "<out-6@gmail.com>" }, "Interested!") });
    const s = await poll({ dryRun: true });
    expect(s).toMatchObject({ dryRun: true, replies: 1 });
    expect(s.details[0]).toMatchObject({ from: "dry@run.com", outcome: "reply" });
    expect((await db.lead.findUniqueOrThrow({ where: { id: lead.id } })).status).toBe("MESSAGED");
    expect(await db.emailMessage.count({ where: { direction: "IN" } })).toBe(0);
    expect(await db.inboxCursor.count()).toBe(0);
  });

  it("Unassigned: link to a lead (applies reply effects) or create a lead", async () => {
    const { linkInboundToLead, createLeadFromInbound } = await import("@/features/inbox/actions");
    const lead = await db.lead.create({ data: { workspaceId: wsId, businessName: "Cool Gym", email: "owner@coolgym.com", status: "MESSAGED" } });
    inbox.messages.push(
      { uid: 1, raw: raw({ From: "Coach <coach@coolgym.com>", To: OUR, Subject: "Re: gloves", "Message-ID": "<l-1@x>" }, "Our coach here — price for 50 pairs?") },
      { uid: 2, raw: raw({ From: "Lee <lee@freshco.au>", To: OUR, Subject: "Hello", "Message-ID": "<l-2@x>" }, "Not interested.") },
    );
    // The coach writes from a different address → unmatched, lands in Unassigned.
    expect(await poll()).toMatchObject({ unassigned: 2 });
    const first = await db.emailMessage.findFirstOrThrow({ where: { messageId: "<l-1@x>" } });

    const linked = await linkInboundToLead(first.id, lead.id);
    expect(linked.ok).toBe(true);
    const after = await db.lead.findUniqueOrThrow({ where: { id: lead.id }, include: { activities: true } });
    expect(after.status).toBe("REPLIED");
    expect(after.activities.some((x) => x.type === "EMAIL_REPLY")).toBe(true);

    const second = await db.emailMessage.findFirstOrThrow({ where: { messageId: "<l-2@x>" } });
    const created = await createLeadFromInbound(second.id, { workspaceId: wsId, businessName: "Fresh Co" });
    if (!created.ok) throw new Error(created.error);
    const newLead = await db.lead.findUniqueOrThrow({ where: { id: created.data.leadId } });
    expect(newLead).toMatchObject({ email: "lee@freshco.au", contactPerson: "Lee", websiteDomain: "freshco.au", doNotContact: true }); // "Not interested" → opt-out
    expect(await db.suppression.findUnique({ where: { email: "lee@freshco.au" } })).not.toBeNull();
  });
});
