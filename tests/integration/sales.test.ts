/**
 * Phase 6: suppliers, quotes (numbering, PDF email), samples and orders against real Postgres.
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

class FakeProvider implements EmailProvider {
  readonly name = "fake";
  sent: OutgoingEmail[] = [];
  async send(email: OutgoingEmail) {
    this.sent.push(email);
    return { messageId: `<${randomUUID()}@fake>` };
  }
}

describe.skipIf(!DB_URL)("sales (integration)", () => {
  let db: PrismaClient;
  const provider = new FakeProvider();
  const WS = "sales-ws";
  let wsId: string;
  const year = new Date().getFullYear(); // business timezone year; tests don't run at New Year's midnight

  beforeAll(async () => {
    process.env.SMTP_USER = "thehunar.official@gmail.com";
    ({ db } = await import("@/server/db"));
    const { setEmailProviderForTests } = await import("@/server/email");
    setEmailProviderForTests(provider);
    const ws = await db.workspace.create({
      data: { handle: "sales.test", slug: WS, name: "Sales WS", fromName: "TheHunar", defaultSignature: "TheHunar\nLeather & fight gear", sortOrder: 40 },
    });
    wsId = ws.id;
    await db.settings.upsert({ where: { id: 1 }, create: { id: 1, usdToPkrRate: 280 }, update: { usdToPkrRate: 280, dailyEmailLimit: 50 } });
  }, 60_000);

  beforeEach(async () => {
    provider.sent = [];
    await db.emailMessage.deleteMany({});
    await db.order.deleteMany({});
    await db.quote.deleteMany({});
    await db.sample.deleteMany({});
    await db.counter.deleteMany({});
    await db.lead.deleteMany({ where: { workspaceId: wsId } });
  });

  afterAll(async () => {
    const { setEmailProviderForTests } = await import("@/server/email");
    setEmailProviderForTests(null);
  });

  const newLead = (data: Record<string, unknown> = {}) =>
    db.lead.create({ data: { workspaceId: wsId, businessName: `Gym ${randomUUID().slice(0, 6)}`, email: `sam-${randomUUID().slice(0, 6)}@ironfist.co.uk`, contactPerson: "Sam", status: "REPLIED", ...data } });

  const quoteInput = { items: [{ product: "16oz gloves", qty: 100, unitPriceUsd: 12.5 }], terms: "MOQ 50", validUntil: "2030-01-31" };

  it("suppliers: phone is normalized to E.164; products save with price tiers", async () => {
    const { saveSupplier, saveSupplierProduct } = await import("@/features/suppliers/actions");
    const res = await saveSupplier(WS, null, { name: "Ali Leather", phone: "0300 1234567", qualityRating: 4 });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const s = await db.supplier.findUniqueOrThrow({ where: { id: res.data.id } });
    expect(s.phone).toBe("+923001234567");
    expect((await saveSupplier(WS, null, { name: "Bad", phone: "12" })).ok).toBe(false);

    expect((await saveSupplierProduct("all", s.id, null, { name: "Gloves", price50Pkr: 1500, price100Pkr: 1400, price300Pkr: 1250, moq: 50 })).ok).toBe(true);
    const dup = await saveSupplierProduct(WS, s.id, null, { name: "Gloves" });
    expect(dup.ok).toBe(false);
  });

  it("quote numbers are sequential and unique under concurrency; only drafts can be edited", async () => {
    const lead = await newLead();
    const { createQuote, updateQuote, setQuoteStatus } = await import("@/features/quotes/actions");
    const results = await Promise.all(Array.from({ length: 5 }, () => createQuote(WS, lead.id, quoteInput)));
    const numbers = results.map((r) => (r.ok ? r.data.number : "fail")).sort();
    expect(numbers).toEqual([1, 2, 3, 4, 5].map((n) => `Q-${year}-000${n}`));

    const id = results[0]!.ok ? results[0]!.data.id : "";
    const q = await db.quote.findUniqueOrThrow({ where: { id } });
    expect(Number(q.totalUsd)).toBe(1250);

    expect((await updateQuote(WS, id, { ...quoteInput, items: [{ product: "Gloves", qty: 200, unitPriceUsd: 11 }] })).ok).toBe(true);
    expect(Number((await db.quote.findUniqueOrThrow({ where: { id } })).totalUsd)).toBe(2200);

    expect((await setQuoteStatus(WS, id, "SENT")).ok).toBe(true);
    expect((await updateQuote(WS, id, quoteInput)).ok).toBe(false);
    expect((await setQuoteStatus(WS, id, "DRAFT")).ok).toBe(false);
  });

  it("Email quote attaches the PDF; sending marks the quote Sent and the lead Quoted", async () => {
    const lead = await newLead();
    const { createQuote } = await import("@/features/quotes/actions");
    const { queueEmail } = await import("@/features/email/actions");
    const { dispatchEmail } = await import("@/features/email/send");
    const q = await createQuote(WS, lead.id, quoteInput);
    if (!q.ok) throw new Error(q.error);

    const queued = await queueEmail(WS, lead.id, { subject: "Quote", body: "Hi {{contactPerson}},\n\nAttached.\n\n{{signature}}", idempotencyKey: randomUUID(), quoteId: q.data.id });
    if (!queued.ok) throw new Error(queued.error);
    // Nothing changes until it's actually sent.
    expect((await db.quote.findUniqueOrThrow({ where: { id: q.data.id } })).status).toBe("DRAFT");

    const res = await dispatchEmail(queued.data.id, new Date(Date.now() + 60_000));
    expect(res.status).toBe("SENT");
    const att = provider.sent[0]!.attachments!;
    expect(att).toHaveLength(1);
    expect(att[0]!.filename).toBe(`${q.data.number}.pdf`);
    expect(Buffer.from(att[0]!.content.slice(0, 5)).toString()).toBe("%PDF-");

    const quote = await db.quote.findUniqueOrThrow({ where: { id: q.data.id } });
    expect(quote.status).toBe("SENT");
    expect(quote.sentAt).not.toBeNull();
    expect((await db.lead.findUniqueOrThrow({ where: { id: lead.id } })).status).toBe("QUOTED");
    expect(await db.activity.count({ where: { leadId: lead.id, type: "QUOTE_SENT" } })).toBe(1);
  });

  it("status only moves forward: quoting an ORDER lead keeps it ORDER", async () => {
    const lead = await newLead({ status: "ORDER" });
    const { createQuote, setQuoteStatus } = await import("@/features/quotes/actions");
    const q = await createQuote(WS, lead.id, quoteInput);
    if (!q.ok) throw new Error(q.error);
    await setQuoteStatus(WS, q.data.id, "SENT");
    expect((await db.lead.findUniqueOrThrow({ where: { id: lead.id } })).status).toBe("ORDER");
  });

  it("Mark sample sent logs it and moves the lead to Sample sent; delivery + feedback", async () => {
    const lead = await newLead({ status: "QUOTED" });
    const { createSample, updateSampleDelivery } = await import("@/features/samples/actions");
    const { listSamples } = await import("@/features/samples/queries");
    expect((await createSample(WS, lead.id, { product: "Gloves", costPkr: 4500, courier: "DHL", trackingNumber: "123", sentAt: "2026-11-30" })).ok).toBe(true);
    expect((await db.lead.findUniqueOrThrow({ where: { id: lead.id } })).status).toBe("SAMPLE_SENT");
    expect((await db.activity.findFirstOrThrow({ where: { leadId: lead.id, type: "SAMPLE_SENT" } })).content).toContain("DHL 123");

    expect(await listSamples(wsId, true)).toHaveLength(1);
    const sample = await db.sample.findFirstOrThrow({ where: { leadId: lead.id } });
    expect((await updateSampleDelivery(WS, sample.id, { deliveredAt: "2026-12-05", feedback: "Great stitching" })).ok).toBe(true);
    expect(await listSamples(wsId, true)).toHaveLength(0);
    expect((await db.sample.findUniqueOrThrow({ where: { id: sample.id } })).feedback).toBe("Great stitching");
  });

  it("orders: only from accepted quotes, numbered, rate frozen, lead → Order, payments capped, no delete", async () => {
    const lead = await newLead();
    const supplier = await db.supplier.create({ data: { name: `Sup ${randomUUID().slice(0, 4)}`, products: { create: { name: "Gloves", price100Pkr: 1400 } } }, include: { products: true } });
    const { createQuote, setQuoteStatus } = await import("@/features/quotes/actions");
    const { createOrder, updateOrder } = await import("@/features/orders/actions");
    const q = await createQuote(WS, lead.id, quoteInput);
    if (!q.ok) throw new Error(q.error);
    const items = [{ product: "16oz gloves", qty: 100, unitPriceUsd: 12.5, supplierProductId: supplier.products[0]!.id, supplierCostPkr: 1400 }];

    expect((await createOrder(WS, lead.id, { quoteId: q.data.id, items })).ok).toBe(false); // still a draft
    await setQuoteStatus(WS, q.data.id, "ACCEPTED");
    const created = await createOrder(WS, lead.id, { quoteId: q.data.id, items, dueDate: "2027-01-15" });
    if (!created.ok) throw new Error(created.error);
    expect(created.data.number).toBe(`HO-${year}-0001`);

    const order = await db.order.findUniqueOrThrow({ where: { id: created.data.id } });
    expect(Number(order.usdToPkrRate)).toBe(280);
    expect(Number(order.totalUsd)).toBe(1250);
    expect(order.supplierId).toBe(supplier.id);
    expect((await db.lead.findUniqueOrThrow({ where: { id: lead.id } })).status).toBe("ORDER");

    // A later rate change doesn't touch the order's profit.
    await db.settings.update({ where: { id: 1 }, data: { usdToPkrRate: 300 } });
    const { getOrder } = await import("@/features/orders/queries");
    expect((await getOrder(wsId, order.id)).profit.profit).toBe(750); // 1250 − 140000/280
    await db.settings.update({ where: { id: 1 }, data: { usdToPkrRate: 280 } });

    const base = { status: "SHIPPED" as const, courier: "DHL", trackingNumber: "999", dueDate: "2027-01-15", advancePaidAt: "2026-12-01", balancePaidAt: "", notes: "" };
    expect((await updateOrder(WS, order.id, { ...base, advancePaidUsd: 1000, balancePaidUsd: 500 })).ok).toBe(false);
    expect((await updateOrder(WS, order.id, { ...base, advancePaidUsd: 625, balancePaidUsd: 0 })).ok).toBe(true);
    const updated = await getOrder(wsId, order.id);
    expect(updated.outstandingUsd).toBe(625);
    expect(updated.shippedAt).not.toBeNull();

    // Orders can't be deleted: the lead is protected and there's no delete action.
    await expect(db.lead.delete({ where: { id: lead.id } })).rejects.toThrow();
    const actions = await import("@/features/orders/actions");
    expect(Object.keys(actions).some((k) => /delete/i.test(k))).toBe(false);
  });
});
