/**
 * Prompt builders and output cleanup for the AI helpers. Pure: no I/O, unit tested.
 * Inputs are only what we already store on the lead. Nothing is scraped.
 */

export type FirstLineInput = {
  businessName: string;
  website: string | null;
  instagram: string | null;
  productInterest: string | null;
  notes: string | null;
  workspaceName: string;
};

export function firstLinePrompt(lead: FirstLineInput) {
  const facts = [
    `Business name: ${lead.businessName}`,
    lead.website && `Website: ${lead.website}`,
    lead.instagram && `Instagram: @${lead.instagram}`,
    lead.productInterest && `Product they might want: ${lead.productInterest}`,
    lead.notes && `My notes about them:\n${lead.notes.slice(0, 2000)}`,
  ].filter(Boolean);

  return {
    system:
      `You write the opening sentence of a short B2B cold email from ${lead.workspaceName}, a Pakistani manufacturer, ` +
      `to a business that might buy its products. Write exactly one natural sentence, at most 30 words, that shows the ` +
      `email was written for this specific business. Use only the facts given; never invent achievements, posts, ` +
      `numbers or events. If the facts are thin, refer plainly to what the business does. No greeting, no flattery ` +
      `clichés ("I hope this finds you well", "I came across"), no exclamation marks, no emojis, no sales pitch. ` +
      `Reply with the sentence only.`,
    prompt: facts.join("\n"),
  };
}

export type ReplyDraftInput = {
  workspaceName: string;
  lead: { businessName: string; contactPerson: string | null; productInterest: string | null };
  inbound: { subject: string; text: string };
  templates: { name: string; body: string }[];
};

export function replyDraftPrompt(input: ReplyDraftInput) {
  const reference = input.templates
    .map((t) => `### ${t.name}\n${t.body.slice(0, 3000)}`)
    .join("\n\n")
    .slice(0, 15_000);

  return {
    system:
      `You draft email replies for ${input.workspaceName}, a Pakistani manufacturer selling to overseas businesses. ` +
      `Answer the customer's email briefly and helpfully, in plain friendly English. For prices, MOQ, samples, lead ` +
      `times or shipping, use ONLY what the reference templates say; if they don't cover a question, write ` +
      `"[fill in: …]" instead of guessing. Write the body only: no subject line, start with "Hi {{contactPerson}},", ` +
      `and end with a line containing only {{signature}}. Don't use any other {{placeholders}}.`,
    prompt:
      `Customer: ${input.lead.contactPerson ?? "unknown"} at ${input.lead.businessName}` +
      (input.lead.productInterest ? ` (interested in ${input.lead.productInterest})` : "") +
      `\n\nTheir email (subject: ${input.inbound.subject}):\n"""\n${input.inbound.text.slice(0, 6000)}\n"""\n\n` +
      `Reference templates (our wording, prices and terms):\n${reference || "(none)"}`,
  };
}

/** One clean sentence: no wrapping quotes, labels or extra lines. */
export function cleanFirstLine(raw: string): string {
  const line = raw
    .trim()
    .split(/\n+/)
    .map((l) => l.trim())
    .find(Boolean) ?? "";
  return line
    .replace(/^(first line|opening line|sentence)\s*:\s*/i, "")
    .replace(/^["“”'‘’]+|["“”'‘’]+$/g, "")
    .trim();
}

/** Draft body: trims, removes a stray "Subject:" line, guarantees the signature placeholder. */
export function cleanReplyDraft(raw: string): string {
  let body = raw.trim().replace(/^subject:.*\n+/i, "").trim();
  if (!/\{\{\s*signature\s*\}\}/.test(body)) body = `${body}\n\n{{signature}}`;
  return body;
}
