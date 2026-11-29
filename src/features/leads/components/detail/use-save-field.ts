"use client";

import { useCallback } from "react";
import { toast } from "sonner";
import { updateLead } from "@/features/leads/actions";
import type { LeadPatchInput } from "@/features/leads/schemas";

const ON_LABEL = { email: "email", instagram: "Instagram", domain: "website" } as const;

/** Saves one lead field; warns (without blocking) when the new value matches another lead. */
export function useSaveField(ws: string, leadId: string) {
  return useCallback(
    async (patch: LeadPatchInput): Promise<boolean> => {
      const res = await updateLead(ws, leadId, patch);
      if (!res.ok) {
        toast.error(res.error);
        return false;
      }
      const [first, ...rest] = res.data.duplicates;
      if (first) {
        toast.warning("Possible duplicate", {
          description: `${first.businessName} (@${first.workspaceHandle}) has the same ${first.matchedOn
            .map((o) => ON_LABEL[o])
            .join(", ")}${rest.length ? ` — and ${rest.length} more` : ""}.`,
          action: { label: "Open", onClick: () => window.open(`/${first.workspaceSlug}/leads/${first.id}`, "_blank") },
          duration: 10_000,
        });
      }
      return true;
    },
    [ws, leadId],
  );
}
