"use client";

import { useState, useTransition } from "react";
import { MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { logActivity } from "@/features/leads/actions";
import { whatsappLink } from "@/features/leads/normalize";

type Props = {
  ws: string;
  leadId: string;
  phone: string | null;
  contactPerson: string | null;
  businessName: string;
  productInterest: string | null;
};

export function WhatsAppButton({ ws, leadId, phone, contactPerson, businessName, productInterest }: Props) {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState(
    `Hi ${contactPerson?.split(" ")[0] || "there"}, this is Hunar from Sialkot, Pakistan. ` +
      `Following up about ${productInterest ? `private-label ${productInterest.toLowerCase()}` : "private-label products"} for ${businessName}.`,
  );
  const [logIt, setLogIt] = useState(true);
  const [, startTransition] = useTransition();
  const href = whatsappLink(phone, message);

  if (!href) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <span tabIndex={0}>
            <Button size="sm" variant="outline" disabled>
              <MessageCircle className="size-4" /> WhatsApp
            </Button>
          </span>
        </TooltipTrigger>
        <TooltipContent>Add a phone number with country code first</TooltipContent>
      </Tooltip>
    );
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button size="sm" variant="outline">
          <MessageCircle className="size-4" /> WhatsApp
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-80" align="start">
        <div className="grid gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="wa-message">Message</Label>
            <Textarea id="wa-message" rows={5} value={message} onChange={(e) => setMessage(e.target.value)} />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={logIt} onCheckedChange={(v) => setLogIt(Boolean(v))} />
            Log as WhatsApp contact
          </label>
          <Button asChild>
            <a
              href={href}
              target="_blank"
              rel="noreferrer"
              onClick={() => {
                setOpen(false);
                if (!logIt) return;
                startTransition(async () => {
                  const res = await logActivity(ws, leadId, { type: "WHATSAPP", content: message });
                  if (res.ok) toast.success("WhatsApp logged");
                  else toast.error(res.error);
                });
              }}
            >
              <MessageCircle className="size-4" /> Open WhatsApp
            </a>
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
