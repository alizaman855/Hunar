/**
 * Template rendering and email body building. Pure and client-safe: the live preview
 * and the server (which re-renders before sending) use the same code, so what you
 * preview is what goes out.
 */

export const TEMPLATE_VARIABLES = ["contactPerson", "businessName", "productInterest", "personalLine", "signature"] as const;
export type TemplateVariable = (typeof TEMPLATE_VARIABLES)[number];
export type TemplateVars = Record<TemplateVariable, string | null | undefined>;

export const VARIABLE_LABEL: Record<TemplateVariable, string> = {
  contactPerson: "Contact person",
  businessName: "Business name",
  productInterest: "Product interest",
  personalLine: "Personal first line",
  signature: "Signature",
};

/** Used when the lead's value is empty. Variables without a fallback render as "". */
export const VARIABLE_FALLBACK: Partial<Record<TemplateVariable, string>> = { contactPerson: "there" };

export type RenderResult = {
  subject: string;
  body: string;
  /** Variables the template uses */
  used: TemplateVariable[];
  /** Shown in the preview; sending is still allowed. */
  warnings: string[];
  /** Sending is blocked until these are fixed. */
  blockers: string[];
};

const VAR_RE = /\{\{\s*([a-zA-Z_]+)\s*\}\}/g;
const isKnown = (name: string): name is TemplateVariable => (TEMPLATE_VARIABLES as readonly string[]).includes(name);

export function renderTemplate(template: { subject: string; body: string }, vars: TemplateVars): RenderResult {
  const used = new Set<TemplateVariable>();
  const unknown = new Set<string>();

  const replace = (text: string) =>
    text.replace(VAR_RE, (match, name: string) => {
      if (!isKnown(name)) {
        unknown.add(name);
        return match;
      }
      used.add(name);
      const value = vars[name]?.trim();
      return value || VARIABLE_FALLBACK[name] || "";
    });

  const subject = replace(template.subject).replace(/\s+/g, " ").trim();
  const body = replace(template.body)
    .replace(/[ \t]+\n/g, "\n") // trailing spaces left by empty variables
    .replace(/\n{3,}/g, "\n\n") // blank lines left by an empty variable on its own line
    .trim();

  const warnings: string[] = [];
  const blockers: string[] = [];

  for (const name of unknown) blockers.push(`Unknown variable {{${name}}} — fix or remove it.`);
  for (const name of used) {
    if (vars[name]?.trim()) continue;
    if (name === "personalLine") {
      blockers.push("{{personalLine}} is empty for this lead. Write a personal first line on the lead page, or remove it from the email.");
    } else if (VARIABLE_FALLBACK[name]) {
      warnings.push(`${VARIABLE_LABEL[name]} is empty — using “${VARIABLE_FALLBACK[name]}”.`);
    } else {
      warnings.push(`${VARIABLE_LABEL[name]} ({{${name}}}) is empty for this lead.`);
    }
  }
  if (!subject) blockers.push("Subject is empty.");
  if (!body) blockers.push("Body is empty.");

  return { subject, body, used: [...used], warnings, blockers };
}

const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/**
 * The text and HTML parts that actually go out. The HTML looks like a plain email:
 * no images, no tracking pixels, no generated links (mail apps still auto-link the
 * website in the signature). The unsubscribe line is always appended.
 */
export function buildEmailParts(body: string, unsubscribeText: string): { text: string; html: string } {
  const unsubscribe = unsubscribeText.trim();
  const text = unsubscribe ? `${body}\n\n${unsubscribe}` : body;

  const paragraphs = body
    .split(/\n{2,}/)
    .map((p) => `<p style="margin:0 0 14px 0">${escapeHtml(p).replace(/\n/g, "<br>")}</p>`)
    .join("\n");
  const footer = unsubscribe
    ? `\n<p style="margin:24px 0 0 0;color:#888888;font-size:12px">${escapeHtml(unsubscribe)}</p>`
    : "";
  const html =
    `<!doctype html><html><head><meta charset="utf-8"></head>` +
    `<body style="margin:0;padding:0"><div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.5;color:#222222">\n` +
    `${paragraphs}${footer}\n</div></body></html>`;

  return { text, html };
}

export type SendBlockCode = "NO_EMAIL" | "DO_NOT_CONTACT" | "BOUNCED" | "SUPPRESSED";
export type SendBlock = { code: SendBlockCode; message: string };

/** Why a lead can't be emailed, or null when it can. */
export function sendBlock(
  lead: { email: string | null; doNotContact: boolean; emailBounced: boolean },
  suppression: { reason: string; on: "email" | "domain"; value: string } | null,
): SendBlock | null {
  if (!lead.email) return { code: "NO_EMAIL", message: "This lead has no email address. Add one in the Contact section." };
  if (lead.doNotContact) {
    return { code: "DO_NOT_CONTACT", message: "This lead is marked Do not contact. Untick it in the Pipeline section if that's wrong." };
  }
  if (lead.emailBounced) {
    return { code: "BOUNCED", message: "An earlier email to this address bounced. Fix the address and clear the bounce before sending again." };
  }
  if (suppression) {
    return {
      code: "SUPPRESSED",
      message: `${suppression.value} is on the suppression list (${suppression.reason.toLowerCase()}). Emails to it are never sent.`,
    };
  }
  return null;
}
