/**
 * Pure classification of inbound mail. Covered by tests/inbox-classify.test.ts.
 */

export type InboundMail = {
  messageId: string | null;
  inReplyTo: string | null;
  references: string[];
  fromAddress: string | null;
  fromName: string | null;
  toAddress: string | null;
  subject: string;
  text: string;
  html: string | null;
  date: Date | null;
  /** Lower-cased header name → value (first occurrence). */
  headers: Record<string, string>;
  /** MIME type of the top-level message, e.g. "multipart/report". */
  contentType: string | null;
  /** Text of delivery-report parts (message/delivery-status, text/rfc822-headers) — bounces only. */
  reportText?: string;
};

/** The reply's own text, without quoted history ("> …", "On … wrote:", forwarded blocks). */
export function stripQuoted(text: string): string {
  const out: string[] = [];
  for (const line of text.replace(/\r\n/g, "\n").split("\n")) {
    const t = line.trim();
    if (/^On .+(wrote|schrieb|a écrit|escribió):?$/i.test(t)) break;
    if (/^-{2,}\s*(Original Message|Forwarded message)/i.test(t)) break;
    if (/^_{5,}$/.test(t)) break; // Outlook separator
    if (/^From:\s.+/i.test(t) && out.some((l) => l.trim())) break; // Outlook quoted header block
    if (t.startsWith(">")) continue;
    out.push(line);
  }
  return out.join("\n").trim();
}

const OPT_OUT = /\b(stop|unsubscribe|remove me|take me off|not interested|no thanks?|opt[\s-]?out)\b/i;

/** Opt-out wording in the reply's own text (quoted history is ignored). */
export function isOptOut(mail: Pick<InboundMail, "text" | "subject">): boolean {
  const own = stripQuoted(mail.text);
  if (OPT_OUT.test(own)) return true;
  // "unsubscribe" in the subject comes from mail apps' List-Unsubscribe buttons.
  return /^\s*unsubscribe\b/i.test(mail.subject);
}

export function isBounce(mail: Pick<InboundMail, "fromAddress" | "subject" | "contentType" | "headers">): boolean {
  const from = mail.fromAddress?.toLowerCase() ?? "";
  if (/^(mailer-daemon|postmaster)@/.test(from)) return true;
  if (mail.contentType?.toLowerCase() === "multipart/report" && /delivery-status/i.test(mail.headers["content-type"] ?? "")) return true;
  if (mail.headers["x-failed-recipients"]) return true;
  return /^(delivery status notification \(failure\)|undeliverable|undelivered mail|mail delivery (failed|subsystem)|returned mail|failure notice|delivery failure)/i.test(
    mail.subject.trim(),
  );
}

/** Failed recipient addresses and the Message-IDs of the original email(s) in a bounce. */
export function bounceDetails(mail: Pick<InboundMail, "text" | "headers" | "references" | "inReplyTo" | "reportText">): {
  recipients: string[];
  messageIds: string[];
  reason: string | null;
} {
  const text = `${mail.text}\n${mail.reportText ?? ""}`;
  const recipients = new Set<string>();
  for (const r of (mail.headers["x-failed-recipients"] ?? "").split(",")) if (r.trim()) recipients.add(r.trim().toLowerCase());
  for (const m of text.matchAll(/(?:Final|Original)-Recipient:\s*rfc822;\s*<?([^\s<>;]+@[^\s<>;]+)>?/gi)) recipients.add(m[1]!.toLowerCase());
  // Gmail: "Your message wasn't delivered to x@y.com because …"
  for (const m of text.matchAll(/wasn'?t delivered to\s+<?([^\s<>]+@[^\s<>]+?)>?\s+because/gi)) recipients.add(m[1]!.toLowerCase());

  const ids = new Set<string>([...mail.references, ...(mail.inReplyTo ? [mail.inReplyTo] : [])]);
  for (const m of text.matchAll(/^Message-ID:\s*(<[^<>\s]+>)/gim)) ids.add(m[1]!);

  const reason =
    text.match(/Diagnostic-Code:\s*(.+)/i)?.[1]?.trim() ??
    text.match(/because\s+(.{10,160}?)(?:\.|\n)/i)?.[1]?.trim() ??
    null;
  return { recipients: [...recipients], messageIds: [...ids], reason };
}

/** Newsletters, notifications and other bulk mail that never needs a human reply. */
export function isBulk(mail: Pick<InboundMail, "headers" | "fromAddress">): boolean {
  const h = mail.headers;
  if (h["list-id"] || h["list-unsubscribe"]) return true;
  if (/^(bulk|list|junk)$/i.test((h.precedence ?? "").trim())) return true;
  if (/^(no-?reply|do-?not-?reply|notifications?|newsletter|info|support|billing|alerts?)@/i.test(mail.fromAddress ?? "")) return true;
  return false;
}

/** Out-of-office and other automatic replies: saved, but don't count as a real reply. */
export function isAutoReply(mail: Pick<InboundMail, "headers" | "subject">): boolean {
  const auto = (mail.headers["auto-submitted"] ?? "").toLowerCase();
  if (auto && auto !== "no") return true;
  if (mail.headers["x-autoreply"] || mail.headers["x-autorespond"]) return true;
  return /^(auto(matic)?[\s-]?reply|out of (the )?office|abwesenheit|automatische antwort)/i.test(mail.subject.trim());
}

/** Short plain-text snippet for activities and notifications. */
export function snippet(text: string, max = 280): string {
  const s = stripQuoted(text).replace(/\s+/g, " ").trim();
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}
