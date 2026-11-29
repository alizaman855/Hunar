import "server-only";
import { Prisma, type LeadStatus } from "@prisma/client";
import { db } from "@/server/db";
import { addDays, calendarDateIn, DAY_MS, endOfTodayIn, startOfTodayIn, toDateInputValue } from "@/lib/dates";
import { countryName } from "@/lib/countries";
import { snippet } from "@/server/inbox/classify";

/**
 * Dashboard read models. Everything is counted or summed in Postgres (count, groupBy,
 * and a few raw SQL GROUP BYs); list queries take at most a handful of rows.
 */

const REPLIED_OR_LATER: LeadStatus[] = ["REPLIED", "QUOTED", "SAMPLE_SENT", "ORDER"];

export async function getKpis(ids: string[]) {
  const lead = { workspaceId: { in: ids } };
  const [total, byStatus, messaged, replied, quoted, samples, orders, money] = await Promise.all([
    db.lead.count({ where: lead }),
    db.lead.groupBy({ by: ["status"], where: lead, _count: { _all: true } }),
    db.lead.count({ where: { ...lead, firstContactAt: { not: null } } }),
    db.lead.count({ where: { ...lead, OR: [{ status: { in: REPLIED_OR_LATER } }, { emails: { some: { direction: "IN" } } }] } }),
    db.lead.count({ where: { ...lead, quotes: { some: {} } } }),
    db.sample.count({ where: { lead } }),
    db.order.count({ where: { lead, status: { not: "CANCELLED" } } }),
    // Profit = total − Σ(qty × supplierCostPkr) / the order's frozen rate.
    db.$queryRaw<{ value: number; profit: number; outstanding: number }[]>`
      SELECT COALESCE(SUM(o."totalUsd"), 0)::float AS value,
             COALESCE(SUM(o."totalUsd" - c.cost / NULLIF(o."usdToPkrRate", 0)), 0)::float AS profit,
             COALESCE(SUM(o."totalUsd" - o."advancePaidUsd" - o."balancePaidUsd"), 0)::float AS outstanding
      FROM "Order" o
      JOIN "Lead" l ON l.id = o."leadId"
      CROSS JOIN LATERAL (
        SELECT COALESCE(SUM((i->>'qty')::numeric * (i->>'supplierCostPkr')::numeric), 0) AS cost
        FROM jsonb_array_elements(o.items) i
      ) c
      WHERE o.status <> 'CANCELLED' AND l."workspaceId" IN (${Prisma.join(ids)})`,
  ]);
  const status = Object.fromEntries(byStatus.map((r) => [r.status, r._count._all])) as Partial<Record<LeadStatus, number>>;
  const m = money[0] ?? { value: 0, profit: 0, outstanding: 0 };
  return {
    total,
    status,
    messaged,
    replied,
    quoted,
    samples,
    orders,
    replyRate: messaged ? Math.round((replied / messaged) * 1000) / 10 : null,
    orderValue: Math.round(m.value * 100) / 100,
    profit: Math.round(m.profit * 100) / 100,
    outstanding: Math.round(m.outstanding * 100) / 100,
  };
}

export type Point = { key: string; label: string; value: number };

/** Fills every day/week in the range so empty ones show as 0. */
function fill(rows: { day: Date | string; n: number }[], keys: { key: string; label: string }[]): Point[] {
  const map = new Map(rows.map((r) => [typeof r.day === "string" ? r.day.slice(0, 10) : r.day.toISOString().slice(0, 10), Number(r.n)]));
  return keys.map((k) => ({ ...k, value: map.get(k.key) ?? 0 }));
}

const shortDate = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

function lastDays(tz: string, n: number) {
  const today = toDateInputValue(new Date(), tz);
  return Array.from({ length: n }, (_, i) => {
    const key = new Date(Date.parse(`${today}T00:00:00Z`) - (n - 1 - i) * DAY_MS).toISOString().slice(0, 10);
    return { key, label: shortDate(key) };
  });
}

function lastWeeks(tz: string, n: number) {
  const { y, m, d } = calendarDateIn(new Date(), tz);
  const todayMs = Date.UTC(y, m - 1, d);
  const monday = todayMs - ((new Date(todayMs).getUTCDay() + 6) % 7) * DAY_MS;
  return Array.from({ length: n }, (_, i) => {
    const key = new Date(monday - (n - 1 - i) * 7 * DAY_MS).toISOString().slice(0, 10);
    return { key, label: `w/c ${shortDate(key)}` };
  });
}

export async function getSeries(ids: string[], tz: string) {
  const since30 = addDays(startOfTodayIn(tz), -29);
  const days = lastDays(tz, 30);
  const weeks = lastWeeks(tz, 12);
  const since12w = new Date(Date.parse(`${weeks[0]!.key}T00:00:00Z`) - DAY_MS); // generous; grouped in tz below
  // Timestamps are stored as UTC without a zone; convert to the business timezone before grouping.
  const local = (col: Prisma.Sql) => Prisma.sql`((${col} AT TIME ZONE 'UTC') AT TIME ZONE ${tz})`;

  const [emails, replies, dms, countries] = await Promise.all([
    db.$queryRaw<{ day: Date; n: number }[]>`
      SELECT ${local(Prisma.sql`"sentAt"`)}::date AS day, COUNT(*)::int AS n
      FROM "EmailMessage"
      WHERE direction = 'OUT' AND status = 'SENT' AND "isTest" = false AND "sentAt" >= ${since30}
        AND "workspaceId" IN (${Prisma.join(ids)})
      GROUP BY 1`,
    db.$queryRaw<{ day: Date; n: number }[]>`
      SELECT date_trunc('week', ${local(Prisma.sql`"receivedAt"`)})::date AS day, COUNT(*)::int AS n
      FROM "EmailMessage"
      WHERE direction = 'IN' AND "leadId" IS NOT NULL AND "receivedAt" >= ${since12w}
        AND "workspaceId" IN (${Prisma.join(ids)})
      GROUP BY 1`,
    db.$queryRaw<{ day: Date; n: number }[]>`
      SELECT ${local(Prisma.sql`a."createdAt"`)}::date AS day, COUNT(*)::int AS n
      FROM "Activity" a JOIN "Lead" l ON l.id = a."leadId"
      WHERE a.type = 'DM_SENT' AND a."createdAt" >= ${since30} AND l."workspaceId" IN (${Prisma.join(ids)})
      GROUP BY 1`,
    db.lead.groupBy({ by: ["country"], where: { workspaceId: { in: ids } }, _count: { _all: true }, orderBy: { _count: { country: "desc" } } }),
  ]);

  // Top 8 countries, the rest folded into "Other"; leads without a country last.
  const known = countries.filter((c) => c.country).sort((a, b) => b._count._all - a._count._all);
  const unknown = countries.find((c) => !c.country)?._count._all ?? 0;
  const top: Point[] = known.slice(0, 8).map((c) => ({ key: c.country!, label: countryName(c.country) || c.country!, value: c._count._all }));
  const other = known.slice(8).reduce((s, c) => s + c._count._all, 0);
  if (other) top.push({ key: "other", label: "Other", value: other });
  if (unknown) top.push({ key: "none", label: "No country", value: unknown });

  return { emailsPerDay: fill(emails, days), repliesPerWeek: fill(replies, weeks), dmsPerDay: fill(dms, days), leadsByCountry: top };
}

export type TodayItem = { id: string; href: string; title: string; detail: string };
export type TodaySection = { key: string; label: string; total: number; items: TodayItem[]; allHref?: string };

export async function getToday(workspaces: { id: string; slug: string; handle: string }[], ws: string, tz: string): Promise<TodaySection[]> {
  const ids = workspaces.map((w) => w.id);
  const slug = new Map(workspaces.map((w) => [w.id, w.slug]));
  const multi = workspaces.length > 1;
  const at = (id: string) => (multi ? `@${workspaces.find((w) => w.id === id)?.handle} · ` : "");
  const start = startOfTodayIn(tz);
  const end = endOfTodayIn(tz);
  const weekEnd = addDays(end, 7);
  const TAKE = 5;
  const fmt = (d: Date | null) => (d ? toDateInputValue(d, tz) : "");

  const followWhere: Prisma.LeadWhereInput = { workspaceId: { in: ids }, nextFollowUpAt: { lte: end }, doNotContact: false, status: { notIn: ["LOST", "ORDER"] } };
  const dmWhere: Prisma.DmTaskWhereInput = { workspaceId: { in: ids }, status: "PENDING", dueAt: { lte: end } };
  const replyWhere: Prisma.EmailMessageWhereInput = { direction: "IN", leadId: { not: null }, readAt: null, workspaceId: { in: ids } };
  const sampleWhere: Prisma.SampleWhereInput = { lead: { workspaceId: { in: ids } }, sentAt: { not: null }, deliveredAt: null };
  const orderWhere: Prisma.OrderWhereInput = { lead: { workspaceId: { in: ids } }, dueDate: { lte: weekEnd }, status: { notIn: ["DELIVERED", "CANCELLED"] } };
  const postWhere: Prisma.ContentPostWhereInput = { workspaceId: { in: ids }, scheduledFor: { gte: start, lte: end }, status: { not: "POSTED" } };

  const [follow, followN, dms, dmsN, replies, repliesN, samples, samplesN, orders, ordersN, posts, postsN] = await Promise.all([
    db.lead.findMany({ where: followWhere, orderBy: { nextFollowUpAt: "asc" }, take: TAKE, select: { id: true, workspaceId: true, businessName: true, nextFollowUpAt: true } }),
    db.lead.count({ where: followWhere }),
    db.dmTask.findMany({ where: dmWhere, orderBy: { dueAt: "asc" }, take: TAKE, select: { id: true, workspaceId: true, dueAt: true, lead: { select: { businessName: true, instagram: true } } } }),
    db.dmTask.count({ where: dmWhere }),
    db.emailMessage.findMany({ where: replyWhere, orderBy: { receivedAt: "desc" }, take: TAKE, select: { id: true, workspaceId: true, subject: true, bodyText: true, lead: { select: { id: true, businessName: true } } } }),
    db.emailMessage.count({ where: replyWhere }),
    db.sample.findMany({ where: sampleWhere, orderBy: { sentAt: "asc" }, take: TAKE, select: { id: true, product: true, sentAt: true, courier: true, lead: { select: { id: true, businessName: true, workspaceId: true } } } }),
    db.sample.count({ where: sampleWhere }),
    db.order.findMany({ where: orderWhere, orderBy: { dueDate: "asc" }, take: TAKE, select: { id: true, number: true, status: true, dueDate: true, lead: { select: { businessName: true, workspaceId: true } } } }),
    db.order.count({ where: orderWhere }),
    db.contentPost.findMany({ where: postWhere, orderBy: { createdAt: "asc" }, take: TAKE, select: { id: true, workspaceId: true, type: true, product: true, caption: true, status: true } }),
    db.contentPost.count({ where: postWhere }),
  ]);

  const one = (w: string | undefined) => (multi ? undefined : w);
  return [
    {
      key: "follow",
      label: "Follow-ups due",
      total: followN,
      allHref: one(`/${ws}/leads?due=1`),
      items: follow.map((l) => ({ id: l.id, href: `/${slug.get(l.workspaceId)}/leads/${l.id}`, title: l.businessName, detail: `${at(l.workspaceId)}due ${fmt(l.nextFollowUpAt)}` })),
    },
    {
      key: "dm",
      label: "DM tasks due",
      total: dmsN,
      allHref: `/${ws}/outreach/dm-tasks`,
      items: dms.map((t) => ({ id: t.id, href: `/${slug.get(t.workspaceId)}/outreach/dm-tasks`, title: t.lead.businessName, detail: `${at(t.workspaceId)}${t.lead.instagram ? `@${t.lead.instagram} · ` : ""}due ${fmt(t.dueAt)}` })),
    },
    {
      key: "replies",
      label: "New replies waiting",
      total: repliesN,
      items: replies.map((r) => ({ id: r.id, href: `/${slug.get(r.workspaceId ?? "")}/leads/${r.lead?.id}`, title: r.lead?.businessName ?? "", detail: `${at(r.workspaceId ?? "")}${snippet(r.bodyText, 80) || r.subject}` })),
    },
    {
      key: "samples",
      label: "Samples in transit",
      total: samplesN,
      allHref: one(`/${ws}/samples?filter=in-transit`),
      items: samples.map((s) => ({ id: s.id, href: `/${slug.get(s.lead.workspaceId)}/leads/${s.lead.id}`, title: `${s.product} → ${s.lead.businessName}`, detail: `${at(s.lead.workspaceId)}sent ${fmt(s.sentAt)}${s.courier ? ` · ${s.courier}` : ""}` })),
    },
    {
      key: "orders",
      label: "Orders due this week",
      total: ordersN,
      allHref: one(`/${ws}/orders?status=open`),
      items: orders.map((o) => ({ id: o.id, href: `/${slug.get(o.lead.workspaceId)}/orders/${o.id}`, title: `${o.number} · ${o.lead.businessName}`, detail: `${at(o.lead.workspaceId)}due ${fmt(o.dueDate)} · ${o.status.replace("_", " ").toLowerCase()}` })),
    },
    {
      key: "posts",
      label: "Posts planned today",
      total: postsN,
      allHref: `/${ws}/content?view=week`,
      items: posts.map((p) => ({ id: p.id, href: `/${slug.get(p.workspaceId)}/content?view=week`, title: p.product || p.caption?.slice(0, 60) || p.type.toLowerCase(), detail: `${at(p.workspaceId)}${p.type.toLowerCase()} · ${p.status.toLowerCase()}` })),
    },
  ];
}
