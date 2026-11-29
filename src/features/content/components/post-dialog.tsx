"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, Loader2, Sparkles, Trash2, Upload, X } from "lucide-react";
import { toast } from "sonner";
import type { PostStatus, PostType } from "@prisma/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Field } from "@/features/suppliers/components/supplier-forms";
import { AI_DISABLED_TEXT } from "@/features/ai/constants";
import { captionWithHashtags, parseHashtags, POST_STATUS_LABEL, POST_STATUSES, POST_TYPE_LABEL, POST_TYPES } from "@/features/content/model";
import { deletePost, markPosted, removeMedia, savePost, writeCaption } from "@/features/content/actions";
import type { PostRow } from "@/features/content/queries";

export type WorkspaceOption = { id: string; handle: string };

type Props = {
  ws: string;
  post: PostRow | null;
  defaultDate: string;
  defaultWorkspaceId: string;
  workspaces: WorkspaceOption[];
  aiEnabled: boolean;
  onClose: () => void;
};

const isVideo = (url: string) => /\.(mp4|mov|webm)$/i.test(url);

export function PostDialog({ ws, post, defaultDate, defaultWorkspaceId, workspaces, aiEnabled, onClose }: Props) {
  const router = useRouter();
  const [postId, setPostId] = useState(post?.id ?? null);
  const [media, setMedia] = useState<string[]>(post?.mediaUrls ?? []);
  const [f, setF] = useState({
    workspaceId: post?.workspace.id ?? defaultWorkspaceId,
    date: post ? post.date : defaultDate,
    type: (post?.type ?? "IMAGE") as PostType,
    product: post?.product ?? "",
    caption: post?.caption ?? "",
    hashtags: post?.hashtags.join(" ") ?? "",
    status: (post?.status ?? "IDEA") as PostStatus,
    likes: String(post?.likes ?? 0),
    comments: String(post?.comments ?? 0),
    dmsReceived: String(post?.dmsReceived ?? 0),
    notes: post?.notes ?? "",
  });
  const [errors, setErrors] = useState<Record<string, string[] | undefined>>({});
  const [attempt, setAttempt] = useState(0);
  const [saving, startSave] = useTransition();
  const [busy, startBusy] = useTransition();
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const n = (v: string) => Math.max(0, Math.floor(Number(v) || 0));

  const persist = async () => {
    const res = await savePost(ws, postId, { ...f, likes: n(f.likes), comments: n(f.comments), dmsReceived: n(f.dmsReceived) });
    if (!res.ok) {
      setErrors(res.fieldErrors ?? {});
      toast.error(res.error);
      return null;
    }
    setPostId(res.data.id);
    return res.data.id;
  };

  const save = () =>
    startSave(async () => {
      if (await persist()) {
        toast.success("Post saved");
        router.refresh();
        onClose();
      }
    });

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(captionWithHashtags(f.caption, parseHashtags(f.hashtags)));
      toast.success("Caption + hashtags copied");
    } catch {
      toast.error("Couldn't copy. Select the text and copy it manually.");
    }
  };

  const posted = () =>
    startBusy(async () => {
      const id = await persist(); // keep any edits
      if (!id) return;
      const res = await markPosted(ws, id);
      if (!res.ok) return void toast.error(res.error);
      setF((x) => ({ ...x, status: "POSTED" }));
      toast.success("Marked as posted. Add likes, comments and DMs later.");
      router.refresh();
    });

  const ai = () =>
    startBusy(async () => {
      const res = await writeCaption(ws, { workspaceId: f.workspaceId, type: f.type, product: f.product, notes: f.notes, attempt });
      if (!res.ok) return void toast.error(res.error);
      setAttempt((a) => a + 1);
      setF((x) => ({ ...x, caption: res.data.caption, hashtags: res.data.hashtags || x.hashtags }));
    });

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setUploading(true);
    try {
      const id = postId ?? (await persist()); // a new post is saved first so files have a home
      if (!id) return;
      for (const file of Array.from(files)) {
        const body = new FormData();
        body.append("file", file);
        const res = await fetch(`/uploads/content/${id}`, { method: "POST", body });
        const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
        if (!res.ok || !data.url) toast.error(`${file.name}: ${data.error ?? "upload failed"}`);
        else setMedia((m) => [...m, data.url!]);
      }
      router.refresh();
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const unlink = (url: string) =>
    startBusy(async () => {
      if (!postId) return;
      const res = await removeMedia(ws, postId, url);
      if (!res.ok) return void toast.error(res.error);
      setMedia((m) => m.filter((u) => u !== url));
      router.refresh();
    });

  const remove = () =>
    startBusy(async () => {
      if (!postId || !window.confirm("Delete this post and its files?")) return;
      const res = await deletePost(ws, postId);
      if (!res.ok) return void toast.error(res.error);
      toast.success("Post deleted");
      router.refresh();
      onClose();
    });

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{postId ? "Edit post" : "New post"}</DialogTitle>
        </DialogHeader>

        <div className="grid gap-3 sm:grid-cols-4">
          <Field label="Date" id="c-date">
            <Input id="c-date" type="date" value={f.date} onChange={set("date")} />
          </Field>
          <Field label="Page" id="c-page" error={errors.workspaceId?.[0]}>
            <Select value={f.workspaceId} onValueChange={(v) => setF({ ...f, workspaceId: v })} disabled={workspaces.length === 1}>
              <SelectTrigger id="c-page" className="w-full">
                <SelectValue placeholder="Choose" />
              </SelectTrigger>
              <SelectContent>
                {workspaces.map((w) => (
                  <SelectItem key={w.id} value={w.id}>
                    @{w.handle}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Type" id="c-type">
            <Select value={f.type} onValueChange={(v) => setF({ ...f, type: v as PostType })}>
              <SelectTrigger id="c-type" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {POST_TYPES.map((t) => (
                  <SelectItem key={t} value={t}>
                    {POST_TYPE_LABEL[t]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Status" id="c-status">
            <Select value={f.status} onValueChange={(v) => setF({ ...f, status: v as PostStatus })}>
              <SelectTrigger id="c-status" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {POST_STATUSES.map((s) => (
                  <SelectItem key={s} value={s}>
                    {POST_STATUS_LABEL[s]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <div className="sm:col-span-4">
            <Field label="Product" id="c-product">
              <Input id="c-product" value={f.product} onChange={set("product")} placeholder="16oz boxing gloves" />
            </Field>
          </div>
          <div className="grid gap-1.5 sm:col-span-4">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="c-caption" className="text-sm font-medium">
                Caption
              </label>
              {aiEnabled ? (
                <Button size="sm" variant="outline" className="h-7" onClick={ai} disabled={busy}>
                  {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Sparkles className="size-3.5" />} Write caption
                </Button>
              ) : (
                <span className="text-xs text-muted-foreground">{AI_DISABLED_TEXT}</span>
              )}
            </div>
            <Textarea id="c-caption" rows={5} value={f.caption} onChange={set("caption")} />
          </div>
          <div className="sm:col-span-4">
            <Field label="Hashtags" id="c-tags">
              <Textarea id="c-tags" rows={2} value={f.hashtags} onChange={set("hashtags")} placeholder="#boxinggloves #mma #privatelabel" />
            </Field>
          </div>
          <Field label="Likes" id="c-likes">
            <Input id="c-likes" inputMode="numeric" value={f.likes} onChange={set("likes")} />
          </Field>
          <Field label="Comments" id="c-comments">
            <Input id="c-comments" inputMode="numeric" value={f.comments} onChange={set("comments")} />
          </Field>
          <Field label="DMs received" id="c-dms">
            <Input id="c-dms" inputMode="numeric" value={f.dmsReceived} onChange={set("dmsReceived")} />
          </Field>
          <div />
          <div className="sm:col-span-4">
            <Field label="Notes" id="c-notes">
              <Textarea id="c-notes" rows={2} value={f.notes} onChange={set("notes")} />
            </Field>
          </div>
        </div>

        <div className="grid gap-2">
          <p className="text-sm font-medium">Media</p>
          {media.length > 0 && (
            <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5">
              {media.map((url) => (
                <li key={url} className="group relative aspect-square overflow-hidden rounded-md border bg-muted">
                  {isVideo(url) ? (
                    <video src={url} className="size-full object-cover" muted controls preload="metadata" />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element -- local, session-protected files
                    <img src={url} alt="" className="size-full object-cover" />
                  )}
                  <Button size="icon" variant="secondary" className="absolute top-1 right-1 size-6 opacity-80" aria-label="Remove file" onClick={() => unlink(url)} disabled={busy}>
                    <X className="size-3.5" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
          <div>
            <input ref={fileRef} type="file" accept="image/*,video/*" multiple className="hidden" onChange={(e) => upload(e.target.files)} />
            <Button size="sm" variant="outline" onClick={() => fileRef.current?.click()} disabled={uploading}>
              {uploading ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />} Upload images / videos
            </Button>
          </div>
        </div>

        <DialogFooter className="flex-wrap gap-2 sm:justify-between">
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={copy} disabled={!f.caption.trim() && !f.hashtags.trim()}>
              <Copy className="size-4" /> Copy caption + hashtags
            </Button>
            {f.status !== "POSTED" && (
              <Button variant="outline" onClick={posted} disabled={busy}>
                <Check className="size-4" /> Mark as posted
              </Button>
            )}
            {postId && (
              <Button variant="ghost" className="text-destructive" onClick={remove} disabled={busy}>
                <Trash2 className="size-4" /> Delete
              </Button>
            )}
          </div>
          <Button onClick={save} disabled={saving || !f.workspaceId}>
            {saving && <Loader2 className="size-4 animate-spin" />} Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
