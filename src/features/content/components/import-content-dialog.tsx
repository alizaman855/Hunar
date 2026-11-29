"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FileUp, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { POST_STATUS_LABEL, POST_TYPE_LABEL } from "@/features/content/model";
import { importContentPlan, type ImportRow } from "@/features/content/actions";

/** Preview, then import the tracker's Content Plan tab. */
export function ImportContentDialog({ ws }: { ws: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<{ sheet: string | null; rows: ImportRow[] } | null>(null);
  const [pending, start] = useTransition();

  const run = (commit: boolean) =>
    start(async () => {
      if (!file) return;
      const body = new FormData();
      body.append("file", file);
      if (commit) body.append("commit", "1");
      const res = await importContentPlan(ws, body);
      if (!res.ok) return void toast.error(res.error);
      if (!commit) return setPreview(res.data);
      toast.success(`Imported ${res.data.created} post${res.data.created === 1 ? "" : "s"}`, {
        description: res.data.skipped ? `${res.data.skipped} skipped (already in the planner, or no page)` : undefined,
      });
      setOpen(false);
      setPreview(null);
      setFile(null);
      router.refresh();
    });

  const importable = preview?.rows.filter((r) => r.workspaceId && !r.duplicate).length ?? 0;

  return (
    <>
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
        <FileUp className="size-4" /> Import
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-4xl">
          <DialogHeader>
            <DialogTitle>Import Content Plan</DialogTitle>
            <DialogDescription>
              Upload Hunar_Business_Tracker.xlsx (or a CSV). The “Content Plan” tab is read: Date, Page, Post Type, Product, Caption, Hashtags, Status,
              Likes, Comments, DMs Received. Nothing is saved until you press Import.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap items-center gap-2">
            <Input
              type="file"
              accept=".xlsx,.xls,.ods,.csv"
              className="max-w-sm"
              onChange={(e) => {
                setFile(e.target.files?.[0] ?? null);
                setPreview(null);
              }}
            />
            <Button variant="outline" onClick={() => run(false)} disabled={!file || pending}>
              {pending && !preview && <Loader2 className="size-4 animate-spin" />} Preview
            </Button>
          </div>

          {preview && (
            <>
              <p className="text-sm text-muted-foreground">
                Tab “{preview.sheet}”: {preview.rows.length} rows · {importable} to import
              </p>
              <div className="max-h-96 overflow-auto rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="text-xs">Row</TableHead>
                      <TableHead className="text-xs">Date</TableHead>
                      <TableHead className="text-xs">Page</TableHead>
                      <TableHead className="text-xs">Type</TableHead>
                      <TableHead className="text-xs">Product / caption</TableHead>
                      <TableHead className="text-xs">Status</TableHead>
                      <TableHead className="text-xs">Result</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {preview.rows.map((r) => (
                      <TableRow key={r.row}>
                        <TableCell className="text-xs tabular-nums">{r.row}</TableCell>
                        <TableCell className="text-xs whitespace-nowrap tabular-nums">{r.date || "—"}</TableCell>
                        <TableCell className="text-xs">{r.pageLabel ?? "(this page)"}</TableCell>
                        <TableCell className="text-xs">{POST_TYPE_LABEL[r.type]}</TableCell>
                        <TableCell className="max-w-xs truncate text-xs">{r.product || r.caption}</TableCell>
                        <TableCell className="text-xs">{POST_STATUS_LABEL[r.status]}</TableCell>
                        <TableCell className="text-xs">
                          {!r.workspaceId ? (
                            <span className="text-destructive">Skip</span>
                          ) : r.duplicate ? (
                            <span className="text-muted-foreground">Already imported</span>
                          ) : (
                            <span className="text-emerald-700 dark:text-emerald-300">New</span>
                          )}
                          {r.warnings.map((w) => (
                            <p key={w} className="text-amber-700 dark:text-amber-300">
                              {w}
                            </p>
                          ))}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => run(true)} disabled={!preview || importable === 0 || pending}>
              {pending && preview && <Loader2 className="size-4 animate-spin" />} Import {importable || ""}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
