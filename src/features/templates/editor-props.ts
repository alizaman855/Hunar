import "server-only";
import type { Workspace } from "@prisma/client";
import { isEmailConfigured, senderAddress } from "@/server/email";
import { getSettings } from "@/server/settings";
import { signatureFor } from "@/features/email/send";
import { listPreviewLeads } from "@/features/templates/queries";

/** Shared props for the template editor (new + edit pages). */
export async function templateEditorContext(workspace: Workspace) {
  const [settings, leads] = await Promise.all([getSettings(), listPreviewLeads(workspace.id)]);
  return {
    leads,
    fromName: workspace.fromName,
    fromAddress: senderAddress(),
    signature: signatureFor(workspace, settings.signature),
    unsubscribeText: settings.unsubscribeText,
    configured: isEmailConfigured(),
  };
}
