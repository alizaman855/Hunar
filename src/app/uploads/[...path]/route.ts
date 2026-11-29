import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { db } from "@/server/db";
import { requireUser } from "@/server/auth/guards";
import { MAX_UPLOAD_BYTES, MEDIA_TYPES, resolveUpload, saveContentUpload } from "@/server/uploads";

/**
 * GET  /uploads/content/<postId>/<file>  → serves a stored media file (session required).
 * POST /uploads/content/<postId>         → multipart "file" upload; appends to the post's media.
 * A route handler (not a Server Action) so large videos aren't capped by the action body limit.
 */
type Ctx = { params: Promise<{ path: string[] }> };

export async function GET(_req: Request, { params }: Ctx) {
  await requireUser();
  const { path: parts } = await params;
  const abs = resolveUpload(`/uploads/${parts.map(encodeURIComponent).join("/")}`);
  if (!abs) return new Response("Not found", { status: 404 });
  try {
    const info = await stat(abs);
    if (!info.isFile()) throw new Error("not a file");
    const bytes = await readFile(abs);
    return new Response(bytes, {
      headers: {
        "Content-Type": MEDIA_TYPES[path.extname(abs).toLowerCase()] ?? "application/octet-stream",
        "Content-Length": String(info.size),
        "Cache-Control": "private, max-age=31536000, immutable",
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}

export async function POST(req: Request, { params }: Ctx) {
  await requireUser();
  const { path: parts } = await params;
  if (parts.length !== 2 || parts[0] !== "content") return Response.json({ error: "Not found" }, { status: 404 });
  const post = await db.contentPost.findUnique({ where: { id: parts[1] }, select: { id: true, workspace: { select: { archived: true } } } });
  if (!post || post.workspace.archived) return Response.json({ error: "Post not found." }, { status: 404 });

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File) || file.size === 0) return Response.json({ error: "Choose a file to upload." }, { status: 400 });
  if (file.size > MAX_UPLOAD_BYTES) return Response.json({ error: "Files can be up to 100 MB." }, { status: 413 });

  try {
    const url = await saveContentUpload(post.id, file.name, new Uint8Array(await file.arrayBuffer()));
    await db.contentPost.update({ where: { id: post.id }, data: { mediaUrls: { push: url } } });
    return Response.json({ url });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Upload failed." }, { status: 400 });
  }
}
