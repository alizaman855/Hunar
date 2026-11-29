import "server-only";
import { randomUUID } from "node:crypto";
import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";

/**
 * Local media storage for the content planner (the app runs on this machine).
 * Files live in <project>/uploads (git-ignored) and are served by the
 * session-protected route app/uploads/[...path]. URLs look like
 * /uploads/content/<postId>/<random>-<name>.
 */
export const UPLOAD_ROOT = path.join(process.cwd(), "uploads");
export const MAX_UPLOAD_BYTES = 100 * 1024 * 1024;

export const MEDIA_TYPES: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".heic": "image/heic",
  ".mp4": "video/mp4",
  ".mov": "video/quicktime",
  ".webm": "video/webm",
};

export const isVideoUrl = (url: string) => /\.(mp4|mov|webm)$/i.test(url);

/** Absolute path for a /uploads/... URL, or null if it escapes the upload root. */
export function resolveUpload(url: string): string | null {
  if (!url.startsWith("/uploads/")) return null;
  const rel = decodeURIComponent(url.slice("/uploads/".length));
  const abs = path.resolve(UPLOAD_ROOT, rel);
  return abs.startsWith(UPLOAD_ROOT + path.sep) ? abs : null;
}

export async function saveContentUpload(postId: string, fileName: string, bytes: Uint8Array): Promise<string> {
  const ext = path.extname(fileName).toLowerCase();
  if (!MEDIA_TYPES[ext]) throw new Error(`Unsupported file type ${ext || "(none)"}. Use JPG, PNG, WebP, GIF, HEIC, MP4, MOV or WebM.`);
  const base = path.basename(fileName, path.extname(fileName)).replace(/[^a-zA-Z0-9_-]+/g, "-").slice(0, 40) || "file";
  const name = `${randomUUID().slice(0, 8)}-${base}${ext}`;
  const dir = path.join(UPLOAD_ROOT, "content", postId.replace(/[^a-zA-Z0-9]/g, ""));
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, name), bytes);
  return `/uploads/content/${path.basename(dir)}/${name}`;
}

export async function deleteUpload(url: string) {
  const abs = resolveUpload(url);
  if (abs) await rm(abs, { force: true });
}

export async function deletePostUploads(postId: string) {
  await rm(path.join(UPLOAD_ROOT, "content", postId.replace(/[^a-zA-Z0-9]/g, "")), { recursive: true, force: true });
}
