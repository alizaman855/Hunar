"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Loader2, MessageCirclePlus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { renderTemplate, type TemplateVars } from "@/features/email/render";
import { createDmTask } from "@/features/dm-tasks/actions";

type Props = {
  ws: string;
  leadId: string;
  instagram: string | null;
  templates: { id: string; name: string; body: string }[];
  vars: TemplateVars;
  today: string;
};

export function AddDmTaskDialog({ ws, leadId, instagram, templates, vars, today }: Props) {
  const [open, setOpen] = useState(false);
  const render = (body: string) => renderTemplate({ subject: "-", body }, vars).body;
  const [message, setMessage] = useState(templates[0] ? render(templates[0].body) : "");
  const [dueDate, setDueDate] = useState(today);
  const [pending, start] = useTransition();

  const create = () =>
    start(async () => {
      const res = await createDmTask(ws, leadId, { message, dueDate });
      if (!res.ok) return void toast.error(res.error);
      toast.success("DM task added", { description: "It's on the DM tasks page." });
      setOpen(false);
    });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          <MessageCirclePlus className="size-4" /> Add DM task
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add DM task</DialogTitle>
          <DialogDescription>
            {instagram ? `A reminder to DM @${instagram}. You send it yourself on Instagram.` : "This lead has no Instagram handle yet. Add one in Contact."}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          {templates.length > 0 ? (
            <div className="grid gap-1.5">
              <Label>Template</Label>
              <Select defaultValue={templates[0]!.id} onValueChange={(id) => setMessage(render(templates.find((t) => t.id === id)?.body ?? ""))}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {templates.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              No DM templates yet.{" "}
              <Link href={`/${ws}/outreach/dm-templates`} className="text-gold hover:underline">
                Create one
              </Link>
            </p>
          )}
          <div className="grid gap-1.5">
            <Label htmlFor="dm-message">Message</Label>
            <Textarea id="dm-message" rows={5} value={message} onChange={(e) => setMessage(e.target.value)} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="dm-due">Due</Label>
            <Input id="dm-due" type="date" min={today} value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="w-44" />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button onClick={create} disabled={pending}>
            {pending && <Loader2 className="size-4 animate-spin" />} Add task
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
