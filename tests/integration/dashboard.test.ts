/**
 * Phase 8: dashboard aggregates against real Postgres with known data.
 * Run with `npm run test:integration`.
 */
import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import type { PrismaClient } from "@prisma/client";

const DB_URL = process.env.TEST_DATABASE_URL;
const TZ = "Asia/Karachi";
const DAY = 86_400_000;

describe.skipIf(!DB_URL)("dashboard (integration)", () => {
  let db: PrismaClient;
  let ws: { id: string; slug: string; handle: string };

  beforeAll(async () => {
    ({ db } = await import("@/server/db"));
    ws = await db.workspace.create({ data: { handle: "dash.test", slug: "dash-ws", name: "Dash WS", sortOrder: 60 } });
    const now = Date.now();
    const lead = (data: Record<string, unknown>) =>
      db.lead.create({ data: { workspaceId: ws.id, businessName: `L ${randomUUID().slice(0, 6)}`, ...data } });

    const fresh = await lead({ status: "NOT_CONTACTED", country: "GB", nextFollowUpAt: new Date(now - DAY) });
    const messaged = await lead({ status: "MESSAGED", country: "GB", firstContactAt: new Date(now - 5 * DAY) });
    const replied = await lead({ status: "REPLIED", country: "US", firstContactAt: new Date(now - 5 * DAY) });
    const ordered = await lead({ status: "ORDER", country: "US", firstContactAt: new Date(now - 9 * DAY) });
    await lead({ status: "LOST", firstContactAt: new Date(now - 9 * DAY), doNotContact: true, nextFollowUpAt: new Date(now - DAY) });
    void fresh;

    await db.quote.create({ data: { number: `Q-T-${randomUUID().slice(0, 4)}`, leadId: ordered.id, items: [], totalUsd: 1250 } });
    await db.sample.create({ data: { leadId: replied.id, product: "Gloves", sentAt: new Date(now - 2 * DAY) } });
    const items = [{ product: "Gloves", qty: 100, unitPriceUsd: 12.5, supplierCostPkr: 1400 }];
    await db.order.create({
      data: { number: `HO-T-1-${randomUUID().slice(0, 4)}`, leadId: ordered.id, items, usdToPkrRate: 280, totalUsd: 1250, advancePaidUsd: 625, dueDate: new Date(now + 3 * DAY) },
    });
    await db.order.create({ data: { number: `HO-T-2-${randomUUID().slice(0, 4)}`, leadId: ordered.id, items, usdToPkrRate: 280, totalUsd: 1250, status: "CANCELLED" } });

    // Two emails sent today, one 3 days ago, one test email (ignored); one reply; DMs today.
    const email = (sentAt: Date, isTest = false) =>
      db.emailMessage.create({ data: { workspaceId: ws.id, leadId: messaged.id, direction: "OUT", fromEmail: "a@b.c", toEmail: "x@y.z", subject: "s", bodyText: "b", status: "SENT", sentAt, isTest } });
    await email(new Date(now - 60_000));
    await email(new Date(now - 120_000));
    await email(new Date(now - 3 * DAY));
    await email(new Date(now - 60_000), true);
    await db.emailMessage.create({
      data: { workspaceId: ws.id, leadId: replied.id, direction: "IN", fromEmail: "x@y.z", toEmail: "a@b.c", subject: "Re: s", bodyText: "Interested!", status: "RECEIVED", receivedAt: new Date(now - 60_000) },
    });
    await db.activity.create({ data: { leadId: messaged.id, type: "DM_SENT", createdAt: new Date(now - 60_000) } });
    await db.dmTask.create({ data: { workspaceId: ws.id, leadId: messaged.id, dueAt: new Date(now - DAY) } });
  }, 60_000);

  it("KPIs come from aggregates: counts, reply rate, order value, profit, outstanding", async () => {
    const { getKpis } = await import("@/features/dashboard/queries");
    const k = await getKpis([ws.id]);
    expect(k.total).toBe(5);
    expect(k.messaged).toBe(4);
    expect(k.replied).toBe(2); // REPLIED + ORDER
    expect(k.replyRate).toBe(50);
    expect(k.quoted).toBe(1);
    expect(k.samples).toBe(1);
    expect(k.orders).toBe(1); // cancelled excluded
    expect(k.orderValue).toBe(1250);
    expect(k.profit).toBe(750); // 1250 − 100 × 1400 / 280
    expect(k.outstanding).toBe(625);
    expect(k.status).toMatchObject({ NOT_CONTACTED: 1, MESSAGED: 1, REPLIED: 1, ORDER: 1, LOST: 1 });
  });

  it("series are filled per day/week in the business timezone and skip test emails", async () => {
    const { getSeries } = await import("@/features/dashboard/queries");
    const s = await getSeries([ws.id], TZ);
    expect(s.emailsPerDay).toHaveLength(30);
    expect(s.emailsPerDay.at(-1)!.value).toBe(2);
    expect(s.emailsPerDay.reduce((n, d) => n + d.value, 0)).toBe(3);
    expect(s.repliesPerWeek).toHaveLength(12);
    expect(s.repliesPerWeek.at(-1)!.value).toBe(1);
    expect(s.dmsPerDay.at(-1)!.value).toBe(1);
    expect(s.leadsByCountry).toEqual([
      { key: "GB", label: "United Kingdom", value: 2 },
      { key: "US", label: "United States", value: 2 },
      { key: "none", label: "No country", value: 1 },
    ]);
  });

  it("Today lists what needs doing, with links", async () => {
    const { getToday } = await import("@/features/dashboard/queries");
    const t = Object.fromEntries((await getToday([ws], ws.slug, TZ)).map((s) => [s.key, s]));
    expect(t.follow!.total).toBe(1); // do-not-contact / lost lead excluded
    expect(t.dm!.total).toBe(1);
    expect(t.replies!.total).toBe(1);
    expect(t.samples!.total).toBe(1);
    expect(t.orders!.total).toBe(1);
    expect(t.posts!.total).toBe(0);
    expect(t.orders!.items[0]!.href).toMatch(/^\/dash-ws\/orders\//);
    expect(t.replies!.items[0]!.detail).toContain("Interested!");
  });
});
