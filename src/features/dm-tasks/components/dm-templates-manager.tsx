"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import { Loader2, MessageSquareText, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { renderTemplate, type TemplateVars } from "@/features/email/render";
import { EmptyState } from "@/features/email/components/empty-state";
import { insertAtCursor, VariableChips } from "@/features/email/components/variable-chips";
import { deleteDmTemplate, saveDmTemplate } from "@/features/dm-tasks/actions";

type Template = { id: string; name: string; body: string };

export function DmTemplatesManager({ ws, templates, sampleVars }: { ws: string; templates: Template[]; sampleVars: TemplateVars }) {
  const [editing, setEditing] = useState<Template | "new" | null>(null);
  const [pending, start] = useTransition();

  const remove = (t: Template) =>
    start(async () => {
      if (!window.confirm(`Delete the DM template “${t.name}”?`)) return;
      const res = await deleteDmTemplate(ws, t.id);
      if (!res.ok) return void toast.error(res.error);
      toast.success("Template deleted");
    });

  return (
    <div className="grid gap-3">
      <div>
        <Button size="sm" onClick={() => setEditing("new")}>
          <Plus className="size-4" /> New DM template
        </Button>
      </div>
      {templates.length === 0 ? (
        <EmptyState
          icon={MessageSquareText}
          title="No DM templates yet"
          description={<>Write one with {"{{contactPerson}}"} and the other variables, then pick it on a DM task.</>}
          action={
            <Button size="sm" variant="outline" onClick={() => setEditing("new")}>
              <Plus className="size-4" /> New DM template
            </Button>
          }
        />
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
          {templates.map((t) => (
            <li key={t.id} className="flex items-start gap-3 px-4 py-3 transition-colors hover:bg-raised">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{t.name}</p>
                <p className="mt-1 text-sm break-words whitespace-pre-wrap text-muted-foreground">{t.body}</p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <Button size="icon-sm" variant="ghost" aria-label={`Edit ${t.name}`} onClick={() => setEditing(t)}>
                  <Pencil className="size-4" />
                </Button>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  className="text-destructive [&_svg]:text-destructive"
                  aria-label={`Delete ${t.name}`}
                  disabled={pending}
                  onClick={() => remove(t)}
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {editing && (
        <EditDialog key={editing === "new" ? "new" : editing.id} ws={ws} template={editing === "new" ? null : editing} sampleVars={sampleVars} onClose={() => setEditing(null)} />
      )}
    </div>
  );
}

function EditDialog({ ws, template, sampleVars, onClose }: { ws: string; template: Template | null; sampleVars: TemplateVars; onClose: () => void }) {
  const [name, setName] = useState(template?.name ?? "");
  const [body, setBody] = useState(template?.body ?? "Hey {{contactPerson}}! ");
  const [pending, start] = useTransition();
  const ref = useRef<HTMLTextAreaElement>(null);
  const preview = useMemo(() => renderTemplate({ subject: "-", body }, sampleVars), [body, sampleVars]);

  const save = () =>
    start(async () => {
      const res = await saveDmTemplate(ws, template?.id ?? null, { name, body });
      if (!res.ok) return void toast.error(res.error);
      toast.success("Template saved");
      onClose();
    });

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{template ? "Edit DM template" : "New DM template"}</DialogTitle>
          <DialogDescription>Same variables as email templates. Keep it short. You send it yourself on Instagram.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="dm-name">Name</Label>
            <Input id="dm-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. First DM" />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="dm-body">Message</Label>
            <VariableChips onInsert={(token) => insertAtCursor(ref.current, body, token, setBody)} />
            <Textarea id="dm-body" ref={ref} rows={6} value={body} onChange={(e) => setBody(e.target.value)} />
          </div>
          <div className="rounded-lg border border-border bg-background p-3 text-sm">
            <p className="type-label mb-1">Preview (sample lead)</p>
            <p className="break-words whitespace-pre-wrap">{preview.body || "—"}</p>
            {[...preview.blockers, ...preview.warnings].map((w) => (
              <p key={w} className="mt-1 flex items-start gap-2 text-xs">
                <span aria-hidden className="mt-1 size-2 shrink-0 rounded-full bg-status-replied" />
                {w}
              </p>
            ))}
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} disabled={pending || !name.trim() || !body.trim()}>
            {pending && <Loader2 className="size-4 animate-spin" />} Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
