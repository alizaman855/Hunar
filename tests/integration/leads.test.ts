/**
 * End-to-end tests of the lead server actions against real Postgres.
 * Run with `npm run test:integration` (spins up PGlite + migrations).
 */
import * as XLSX from "xlsx";
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@prisma/client";

const DB_URL = process.env.TEST_DATABASE_URL;
const TEST_USER = { email: "owner@test.dev", name: "Owner", image: null, role: "OWNER" as const };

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

const SERIAL_29_NOV_2026 = 46355;
const HEADERS = ["#", "Brand / Business", "Type", "Country", "Contact Person", "Instagram", "Email", "Website", "Followers", "Product Interest", "Source", "First Contact Date", "Channel", "Follow-up 1 (+3d)", "Follow-up 2 (+7d)", "Follow-up 3 (+14d)", "Status", "Quantity (pcs)", "Quoted Price (USD/pc)", "Order Value (USD)", "Notes"];

function workbookFile(): File {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["Dashboard"], [], [], ["Page", "Total Leads"], ["x", 1]]), "Dashboard");
  const rows = [
    ["@thehunar.pk — Leads"], ["Row 5 is an example"], [], HEADERS,
    [1, "Iron Fist Boxing", "Gym", "UK", "James", "@ironfistboxing", "james@ironfist.co.uk", "ironfist.co.uk", 12000, "Boxing gloves", "Instagram", SERIAL_29_NOV_2026, "DM", "", "", "", "Replied", 100, 18, 1800, "Wants red/black"],
    [2, "Real Gym Ltd", "Fitness studio", "USA", "Sam", "@realgym", "sam@realgym.com", "realgym.com", 8500, "MMA gloves", "Trade fair", "28/11/2026", "Email", "", "", "", "Messaged", 50, 22.5, "", "Met at expo"],
    [3, "Fresh Brand Co", "Brand", "Australia", "Lee", "@freshbrand", "lee@freshbrand.au", "freshbrand.au", 3000, "Boxing gloves", "Instagram", SERIAL_29_NOV_2026, "DM", "", "", "", "Messaged", null, null, "", null],
    [4, "Fresh Brand Co (dup in file)", "Brand", "Australia", null, "@FreshBrand", null, null, null, null, null, null, null, "", "", "", "Not contacted", null, null, "", null],
    [5, null, "Gym", "UK", null, null, "nobody@x.com", null, null, null, null, null, null, "", "", "", "", null, null, "", null],
  ];
  for (let i = 6; i <= 200; i++) rows.push([i, null, null, null, null, null, null, null, null, null, null, null, null, "", "", "", null, null, null, "", null]);
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), "thehunar.pk");
  const buf = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
  return new File([buf], "Hunar_Business_Tracker.xlsx");
}

describe.skipIf(!DB_URL)("lead actions (integration)", () => {
  let db: PrismaClient;
  let ws: Record<string, { id: string; slug: string }>;
  let existingId: string;

  beforeAll(async () => {
    ({ db } = await import("@/server/db"));
    await db.settings.upsert({ where: { id: 1 }, create: { id: 1 }, update: {} });
    const mk = (handle: string, slug: string, sortOrder: number) =>
      db.workspace.create({ data: { handle, slug, name: handle, sortOrder } });
    const [pk, leather] = await Promise.all([mk("thehunar.pk", "thehunar-pk", 0), mk("thehunarleather", "thehunarleather", 1)]);
    await mk("hunarinstruments", "hunarinstruments", 2);
    ws = { pk: pk!, leather: leather! };

    // Same email as the Iron Fist row, but in ANOTHER workspace.
    const existing = await db.lead.create({
      data: { workspaceId: leather!.id, businessName: "Iron Fist (old)", email: "james@ironfist.co.uk", instagram: "ironfist_old", tags: ["uk"] },
    });
    existingId = existing.id;
    await db.suppression.create({ data: { domain: "realgym.com", reason: "UNSUBSCRIBED" } });
    await db.sequence.create({
      data: {
        workspaceId: pk!.id,
        name: "Default",
        steps: { create: [{ order: 0, delayDays: 0, channel: "EMAIL" }] },
      },
    });
  }, 60_000);

  it("imports the tracker: preview classifies, commit creates/merges/skips", async () => {
    const { analyzeImport, previewImport, commitImport } = await import("@/features/leads/import/actions");

    const fd = new FormData();
    fd.set("file", workbookFile());
    fd.set("workspaceId", ws.pk!.id);
    const analysis = await analyzeImport(fd);
    if (!analysis.ok) throw new Error(analysis.error);

    const [dash, pkSheet] = analysis.data.sheets;
    expect(dash!.isLeadSheet).toBe(false);
    expect(pkSheet!.isLeadSheet).toBe(true);
    expect(pkSheet!.headerRowNumber).toBe(4);
    expect(pkSheet!.suggestedWorkspaceId).toBe(ws.pk!.id);
    expect(pkSheet!.rows).toHaveLength(5);
    expect(pkSheet!.skippedEmptyRows).toBe(195);

    const input = {
      fileName: analysis.data.fileName,
      sheets: [{ index: 1, name: pkSheet!.name, workspaceId: ws.pk!.id, mapping: pkSheet!.mapping, rows: pkSheet!.rows }],
    };
    const preview = await previewImport(input);
    if (!preview.ok) throw new Error(preview.error);
    const byName = (n: string) => preview.data.rows.find((r) => r.data.businessName === n)!;

    const ironFist = byName("Iron Fist Boxing");
    expect(ironFist.kind).toBe("duplicate");
    expect(ironFist.isExample).toBe(true);
    expect(ironFist.defaultAction).toBe("skip");
    expect(ironFist.dbMatches[0]).toMatchObject({ id: existingId, workspaceHandle: "thehunarleather", matchedOn: ["email"] });

    const realGym = byName("Real Gym Ltd");
    expect(realGym.kind).toBe("new");
    expect(realGym.suppressed).toMatchObject({ on: "domain", value: "realgym.com" });

    expect(byName("Fresh Brand Co").kind).toBe("new");
    const inFileDup = byName("Fresh Brand Co (dup in file)");
    expect(inFileDup.kind).toBe("duplicate");
    expect(inFileDup.fileMatch?.rowNumber).toBe(7);
    expect(preview.data.counts).toMatchObject({ new: 2, duplicate: 2, invalid: 1, example: 1, suppressed: 1 });

    const decisions = Object.fromEntries(preview.data.rows.map((r) => [r.key, { action: r.defaultAction, mergeIntoId: r.dbMatches[0]?.id }]));
    decisions[ironFist.key] = { action: "merge", mergeIntoId: existingId };

    const committed = await commitImport({ ...input, decisions });
    if (!committed.ok) throw new Error(committed.error);
    expect(committed.data).toEqual({ created: 2, merged: 1, skipped: 2 });

    const gym = await db.lead.findFirstOrThrow({ where: { businessName: "Real Gym Ltd" } });
    expect(gym).toMatchObject({ workspaceId: ws.pk!.id, country: "US", status: "MESSAGED", doNotContact: true, primaryChannel: "EMAIL" });
    expect(gym.firstContactAt?.toISOString()).toBe("2026-11-27T19:00:00.000Z");
    expect(gym.nextFollowUpAt?.toISOString()).toBe("2026-11-30T19:00:00.000Z");
    expect(gym.quotedPriceUsd?.toNumber()).toBe(22.5);

    const merged = await db.lead.findUniqueOrThrow({ where: { id: existingId }, include: { activities: true } });
    expect(merged).toMatchObject({
      workspaceId: ws.leather!.id, // merge keeps the existing lead's workspace
      businessName: "Iron Fist (old)",
      instagram: "ironfist_old", // never overwritten
      country: "GB",
      status: "REPLIED",
      notes: "Wants red/black",
    });
    expect(merged.activities.map((a) => a.type).sort()).toEqual(["NOTE", "STATUS_CHANGE"]);

    // Commit re-checks duplicates: a second identical commit now sees Fresh Brand as a duplicate.
    const again = await previewImport(input);
    if (!again.ok) throw new Error(again.error);
    expect(again.data.rows.find((r) => r.data.businessName === "Fresh Brand Co")!.kind).toBe("duplicate");
  });

  it("status changes log activities and apply side effects", async () => {
    const { createLead, changeLeadStatus, logActivity } = await import("@/features/leads/actions");
    const created = await createLead("thehunar-pk", { businessName: "Status Test Gym", email: "STATUS@test-gym.com", country: "uk" });
    if (!created.ok || !("id" in created.data)) throw new Error("create failed");
    const id = created.data.id;

    let lead = await db.lead.findUniqueOrThrow({ where: { id } });
    expect(lead).toMatchObject({ email: "status@test-gym.com", country: "GB", status: "NOT_CONTACTED" });

    // Logging a DM advances NOT_CONTACTED → MESSAGED and schedules a follow-up.
    expect((await logActivity("thehunar-pk", id, { type: "DM_SENT", content: "Hi!" })).ok).toBe(true);
    lead = await db.lead.findUniqueOrThrow({ where: { id } });
    expect(lead.status).toBe("MESSAGED");
    expect(lead.firstContactAt).not.toBeNull();
    expect(lead.primaryChannel).toBe("INSTAGRAM_DM");
    expect(lead.nextFollowUpAt!.getTime() - lead.lastContactAt!.getTime()).toBe(3 * 86_400_000);

    expect((await changeLeadStatus("thehunar-pk", id, "LOST", "Price too high")).ok).toBe(true);
    lead = await db.lead.findUniqueOrThrow({ where: { id } });
    expect(lead).toMatchObject({ status: "LOST", lostReason: "Price too high", nextFollowUpAt: null });

    const activities = await db.activity.findMany({ where: { leadId: id }, orderBy: { createdAt: "asc" } });
    expect(activities.map((a) => a.type)).toEqual(["DM_SENT", "STATUS_CHANGE", "STATUS_CHANGE"]);
    expect(activities[2]!.content).toBe("Messaged → Lost (Price too high)");

    // Duplicate detection on create (same email, different case).
    const dup = await createLead("thehunar-pk", { businessName: "Dup", email: "status@TEST-GYM.com" });
    expect(dup.ok && "duplicates" in dup.data && dup.data.duplicates[0]?.id).toBe(id);
  });

  it("workspace scoping: actions can't touch another workspace's leads", async () => {
    const { updateLead, bulkDeleteLeads } = await import("@/features/leads/actions");
    const res = await updateLead("thehunar-pk", existingId, { businessName: "hijacked" }); // lead lives in thehunarleather
    expect(res.ok).toBe(false);
    const del = await bulkDeleteLeads("thehunar-pk", [existingId]);
    expect(del.ok).toBe(false);
    expect(await db.lead.count({ where: { id: existingId } })).toBe(1);
  });

  it("bulk enroll skips ineligible leads and never double-enrolls", async () => {
    const { bulkEnroll, bulkAddTag } = await import("@/features/leads/actions");
    const seq = await db.sequence.findFirstOrThrow({ where: { workspaceId: ws.pk!.id } });
    const leads = await db.lead.findMany({ where: { workspaceId: ws.pk!.id }, select: { id: true, businessName: true } });
    const ids = leads.map((l) => l.id);

    const before = Date.now();
    const first = await bulkEnroll("thehunar-pk", ids, seq.id);
    if (!first.ok) throw new Error(first.error);
    // Step 0 is due on activation (not offset by delayDays), nothing sent yet.
    const enrollments = await db.sequenceEnrollment.findMany({ where: { sequenceId: seq.id } });
    for (const e of enrollments) {
      expect(e.currentStep).toBe(0);
      expect(e.lastStepAt).toBeNull();
      expect(e.nextRunAt!.getTime()).toBeGreaterThanOrEqual(before - 1_000);
      expect(e.nextRunAt!.getTime()).toBeLessThanOrEqual(Date.now() + 1_000);
    }
    // Real Gym is do-not-contact (suppressed at import); Status Test Gym is LOST but has email → enrolled.
    expect(first.data.skipped.doNotContact).toBeGreaterThanOrEqual(1);

    const second = await bulkEnroll("thehunar-pk", ids, seq.id);
    if (!second.ok) throw new Error(second.error);
    expect(second.data.enrolled).toBe(0);
    expect(second.data.skipped.alreadyActive).toBe(first.data.enrolled);

    const tagged = await bulkAddTag("thehunar-pk", ids, "VIP");
    expect(tagged.ok && tagged.data.updated).toBe(ids.length);
    const again = await bulkAddTag("thehunar-pk", ids, "vip");
    expect(again.ok && again.data.updated).toBe(0); // no duplicate tags
  });
});
