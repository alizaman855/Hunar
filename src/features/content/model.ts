import type { PostStatus, PostType } from "@prisma/client";
import { excelSerialToDate, parseDateText, type CalendarDate } from "@/lib/dates";
import { normalizeHeader, type RawCell } from "@/features/leads/import/mapping";

/** Content planner: labels, hashtag handling and Content Plan row parsing. Pure and client-safe. */

export const POST_TYPES = ["IMAGE", "CAROUSEL", "REEL", "STORY"] as const satisfies readonly PostType[];
export const POST_TYPE_LABEL: Record<PostType, string> = { IMAGE: "Image", CAROUSEL: "Carousel", REEL: "Reel", STORY: "Story" };
export const POST_STATUSES = ["IDEA", "READY", "POSTED"] as const satisfies readonly PostStatus[];
export const POST_STATUS_LABEL: Record<PostStatus, string> = { IDEA: "Idea", READY: "Ready", POSTED: "Posted" };

/** "#Boxing, gloves  #mma" → ["#boxing", "#gloves", "#mma"] (lowercase, unique, max 30). */
export function parseHashtags(input: string | null | undefined): string[] {
  const tags = (input ?? "")
    .split(/[\s,;]+/)
    .map((t) => t.replace(/^#+/, "").replace(/[^\p{L}\p{N}_]/gu, "").toLowerCase())
    .filter(Boolean)
    .map((t) => `#${t}`);
  return [...new Set(tags)].slice(0, 30);
}

/** What "Copy caption + hashtags" puts on the clipboard. */
export function captionWithHashtags(caption: string | null | undefined, hashtags: string[]): string {
  return [caption?.trim(), hashtags.join(" ")].filter(Boolean).join("\n\n");
}

const TYPE_WORDS: Record<string, PostType> = { image: "IMAGE", photo: "IMAGE", post: "IMAGE", single: "IMAGE", carousel: "CAROUSEL", reel: "REEL", reels: "REEL", video: "REEL", story: "STORY", stories: "STORY" };
const STATUS_WORDS: Record<string, PostStatus> = { idea: "IDEA", planned: "IDEA", draft: "IDEA", todo: "IDEA", ready: "READY", scheduled: "READY", posted: "POSTED", published: "POSTED", done: "POSTED", live: "POSTED" };

export const parsePostType = (v: RawCell): PostType | null => TYPE_WORDS[normalizeHeader(v)] ?? null;
export const parsePostStatus = (v: RawCell): PostStatus | null => STATUS_WORDS[normalizeHeader(v)] ?? null;

// ── Content Plan import ──

export type ContentColumn = "date" | "page" | "type" | "product" | "caption" | "hashtags" | "status" | "likes" | "comments" | "dms" | "notes";
const HEADERS: Record<ContentColumn, string[]> = {
  date: ["date", "postdate", "scheduled", "day"],
  page: ["page", "account", "workspace", "instagrampage"],
  type: ["posttype", "type", "format"],
  product: ["product", "products"],
  caption: ["caption", "captions", "text"],
  hashtags: ["hashtags", "hashtag", "tags"],
  status: ["status"],
  likes: ["likes"],
  comments: ["comments"],
  dms: ["dmsreceived", "dms", "dmreceived"],
  notes: ["notes", "note", "remarks"],
};

/** Header row = the first of the top 15 rows with ≥3 Content Plan columns, including Caption or Post Type. */
export function detectContentHeader(rows: RawCell[][]): { index: number; columns: Partial<Record<ContentColumn, number>> } | null {
  for (let index = 0; index < Math.min(rows.length, 15); index++) {
    const columns: Partial<Record<ContentColumn, number>> = {};
    rows[index]!.forEach((cell, i) => {
      const k = normalizeHeader(cell);
      const col = (Object.keys(HEADERS) as ContentColumn[]).find((c) => HEADERS[c].includes(k));
      if (col && columns[col] === undefined) columns[col] = i;
    });
    if (Object.keys(columns).length >= 3 && (columns.caption !== undefined || columns.type !== undefined)) return { index, columns };
  }
  return null;
}

export type ContentRow = {
  row: number; // 1-based spreadsheet row
  date: CalendarDate | null;
  page: string | null;
  type: PostType;
  product: string | null;
  caption: string | null;
  hashtags: string[];
  status: PostStatus;
  likes: number;
  comments: number;
  dms: number;
  notes: string | null;
  warnings: string[];
};

const text = (v: RawCell | undefined) => (v === null || v === undefined ? null : String(v).trim() || null);
const count = (v: RawCell | undefined) => {
  if (v === null || v === undefined || v === "") return 0;
  const n = typeof v === "number" ? v : Number(String(v).replace(/[,\s]/g, ""));
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : 0;
};

/** One sheet row → a post, or null for an empty row. Unknown type/status fall back to Image/Idea with a warning. */
export function parseContentRow(cells: RawCell[], columns: Partial<Record<ContentColumn, number>>, rowNumber: number): ContentRow | null {
  const get = (c: ContentColumn) => (columns[c] === undefined ? undefined : cells[columns[c]!]);
  const caption = text(get("caption"));
  const product = text(get("product"));
  const rawDate = get("date");
  if (!caption && !product && (rawDate === null || rawDate === undefined)) return null;

  const warnings: string[] = [];
  let date: CalendarDate | null = null;
  if (rawDate !== null && rawDate !== undefined && rawDate !== "") {
    date = typeof rawDate === "number" ? excelSerialToDate(rawDate) : parseDateText(String(rawDate));
    if (!date) warnings.push(`Unreadable date "${rawDate}" — imported without a date`);
  }
  const rawType = get("type");
  const type = parsePostType(rawType ?? null);
  if (rawType && !type) warnings.push(`Unknown post type "${rawType}" — set to Image`);
  const rawStatus = get("status");
  const status = parsePostStatus(rawStatus ?? null);
  if (rawStatus && !status) warnings.push(`Unknown status "${rawStatus}" — set to Idea`);

  return {
    row: rowNumber,
    date,
    page: text(get("page")),
    type: type ?? "IMAGE",
    product,
    caption,
    hashtags: parseHashtags(text(get("hashtags"))),
    status: status ?? "IDEA",
    likes: count(get("likes")),
    comments: count(get("comments")),
    dms: count(get("dms")),
    notes: text(get("notes")),
    warnings,
  };
}

// ── Calendar math on plain yyyy-mm-dd strings (no timezones involved) ──

export type CalendarView = "month" | "week" | "list";

const toUtc = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return Date.UTC(y!, m! - 1, d!);
};
const toIso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
export const addDaysIso = (iso: string, days: number) => toIso(toUtc(iso) + days * 86_400_000);
export const isIsoDate = (s: string | undefined): s is string => Boolean(s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(toUtc(s)));

/** Monday of the week containing `iso`. */
export const weekStart = (iso: string) => addDaysIso(iso, -((new Date(toUtc(iso)).getUTCDay() + 6) % 7));

/** Days shown for a view: a full Monday-start 6-week grid for month, 7 days for week. */
export function calendarDays(view: "month" | "week", anchor: string): string[] {
  const start = view === "week" ? weekStart(anchor) : weekStart(`${anchor.slice(0, 7)}-01`);
  return Array.from({ length: view === "week" ? 7 : 42 }, (_, i) => addDaysIso(start, i));
}

/** The anchor for the previous/next page of a view. */
export function shiftAnchor(view: "month" | "week", anchor: string, dir: -1 | 1): string {
  if (view === "week") return addDaysIso(anchor, 7 * dir);
  const [y, m] = anchor.split("-").map(Number);
  return toIso(Date.UTC(y!, m! - 1 + dir, 1));
}
