/**
 * Phase 7: content planner against real Postgres: import, save, mark posted, uploads.
 * Run with `npm run test:integration`.
 */
import { rm } from "node:fs/promises";
import path from "node:path";
import * as XLSX from "xlsx";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@prisma/client";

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
  return { requireUser: async () => TEST_USER, listWorkspaces, getWorkspaceContext };
});

function workbook(rows: unknown[][]): File {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["Leads"]]), "thehunar.pk");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), "Content Plan");
  const buf = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
  return new File([buf], "Hunar_Business_Tracker.xlsx");
}

describe.skipIf(!DB_URL)("content planner (integration)", () => {
  let db: PrismaClient;
  const WS = "content-ws";
  let wsId: string;

  beforeAll(async () => {
    ({ db } = await import("@/server/db"));
    const ws = await db.workspace.create({ data: { handle: "content.test", slug: WS, name: "Content WS", sortOrder: 50 } });
    wsId = ws.id;
  }, 60_000);

  beforeEach(async () => {
    await db.contentPost.deleteMany({ where: { workspaceId: wsId } });
  });

  afterAll(async () => {
    await rm(path.join(process.cwd(), "uploads", "content"), { recursive: true, force: true }).catch(() => undefined);
  });

  it("imports the Content Plan tab: page → workspace, preview first, re-import skips existing rows", async () => {
    const { importContentPlan } = await import("@/features/content/actions");
    const file = workbook([
      ["Date", "Page", "Post Type", "Product", "Caption", "Hashtags", "Status", "Likes", "Comments", "DMs Received"],
      ["2026-12-01", "content.test", "Reel", "Gloves", "Fight night", "#boxing #mma", "Posted", 120, 8, 3],
      ["2026-12-03", "", "Carousel", "Jackets", "New jackets", "", "Ready", "", "", ""],
      ["2026-12-04", "unknown.page", "Image", "Bags", "x", "", "Idea", "", "", ""],
    ]);

    const preview = new FormData();
    preview.append("file", file);
    const p = await importContentPlan(WS, preview);
    if (!p.ok) throw new Error(p.error);
    expect(p.data.sheet).toBe("Content Plan");
    expect(p.data.rows.map((r) => [r.workspaceId === wsId, r.duplicate])).toEqual([[true, false], [true, false], [false, false]]);
    expect(await db.contentPost.count({ where: { workspaceId: wsId } })).toBe(0);

    const commit = new FormData();
    commit.append("file", file);
    commit.append("commit", "1");
    const c = await importContentPlan(WS, commit);
    if (!c.ok) throw new Error(c.error);
    expect(c.data.created).toBe(2);
    const posted = await db.contentPost.findFirstOrThrow({ where: { workspaceId: wsId, product: "Gloves" } });
    expect(posted).toMatchObject({ type: "REEL", status: "POSTED", likes: 120, comments: 8, dmsReceived: 3, hashtags: ["#boxing", "#mma"] });
    expect(posted.postedAt).not.toBeNull();

    const again = await importContentPlan(WS, commit);
    expect(again.ok && again.data.created).toBe(0);
    expect(await db.contentPost.count({ where: { workspaceId: wsId } })).toBe(2);
  });

  it("save, mark as posted, then stats; leaving Posted clears postedAt", async () => {
    const { savePost, markPosted } = await import("@/features/content/actions");
    const base = { workspaceId: wsId, date: "2026-12-10", type: "IMAGE" as const, product: "Gloves", caption: "Hi", hashtags: "boxing, #MMA", status: "READY" as const, likes: 0, comments: 0, dmsReceived: 0, notes: "" };
    const res = await savePost(WS, null, base);
    if (!res.ok) throw new Error(res.error);
    expect((await db.contentPost.findUniqueOrThrow({ where: { id: res.data.id } })).hashtags).toEqual(["#boxing", "#mma"]);

    expect((await markPosted(WS, res.data.id)).ok).toBe(true);
    expect((await markPosted(WS, res.data.id)).ok).toBe(false);
    const posted = await db.contentPost.findUniqueOrThrow({ where: { id: res.data.id } });
    expect(posted.status).toBe("POSTED");

    await savePost(WS, res.data.id, { ...base, status: "POSTED", likes: 50, comments: 4, dmsReceived: 2 });
    const withStats = await db.contentPost.findUniqueOrThrow({ where: { id: res.data.id } });
    expect(withStats).toMatchObject({ likes: 50, dmsReceived: 2 });
    expect(withStats.postedAt!.getTime()).toBe(posted.postedAt!.getTime());

    await savePost(WS, res.data.id, { ...base, status: "IDEA" });
    expect((await db.contentPost.findUniqueOrThrow({ where: { id: res.data.id } })).postedAt).toBeNull();

    // A workspace the [ws] segment doesn't cover is refused.
    const other = await db.workspace.create({ data: { handle: `other.${Date.now()}`, slug: `other-${Date.now()}`, name: "Other", sortOrder: 99 } });
    expect((await savePost(WS, null, { ...base, workspaceId: other.id })).ok).toBe(false);
  });

  it("uploads media to local storage, serves it, and removes it", async () => {
    const { savePost, removeMedia } = await import("@/features/content/actions");
    const res = await savePost(WS, null, { workspaceId: wsId, date: "", type: "IMAGE", product: "Bag", caption: "", hashtags: "", status: "IDEA", likes: 0, comments: 0, dmsReceived: 0, notes: "" });
    if (!res.ok) throw new Error(res.error);
    const route = await import("@/app/uploads/[...path]/route");

    const body = new FormData();
    body.append("file", new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], "photo.png", { type: "image/png" }));
    const up = await route.POST(new Request("http://x/uploads", { method: "POST", body }), { params: Promise.resolve({ path: ["content", res.data.id] }) });
    const { url } = (await up.json()) as { url: string };
    expect(url).toMatch(new RegExp(`^/uploads/content/${res.data.id}/[a-f0-9]{8}-photo\\.png$`));

    const get = await route.GET(new Request(`http://x${url}`), { params: Promise.resolve({ path: url.split("/").slice(2) }) });
    expect(get.headers.get("Content-Type")).toBe("image/png");
    expect(new Uint8Array(await get.arrayBuffer())).toEqual(new Uint8Array([0x89, 0x50, 0x4e, 0x47]));

    const bad = new FormData();
    bad.append("file", new File(["x"], "evil.exe"));
    expect((await route.POST(new Request("http://x", { method: "POST", body: bad }), { params: Promise.resolve({ path: ["content", res.data.id] }) })).status).toBe(400);
    const escape = await route.GET(new Request("http://x"), { params: Promise.resolve({ path: ["..", "package.json"] }) });
    expect(escape.status).toBe(404);

    expect((await removeMedia(WS, res.data.id, url)).ok).toBe(true);
    expect((await db.contentPost.findUniqueOrThrow({ where: { id: res.data.id } })).mediaUrls).toEqual([]);
    const gone = await route.GET(new Request(`http://x${url}`), { params: Promise.resolve({ path: url.split("/").slice(2) }) });
    expect(gone.status).toBe(404);
  });
});
