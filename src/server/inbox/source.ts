import "server-only";
import { ImapFlow } from "imapflow";
import { simpleParser, type AddressObject } from "mailparser";
import type { InboundMail } from "@/server/inbox/classify";

export type FetchedMessage = { uid: number; mail: InboundMail };
export type FetchResult = { uidValidity: bigint; messages: FetchedMessage[] };
export type Cursor = { uidValidity: bigint | null; lastUid: number };

/** Where inbound mail comes from. IMAP in production; tests use an in-memory fake. */
export interface InboxSource {
  fetchNew(cursor: Cursor, opts: { sinceDays: number; limit: number }): Promise<FetchResult>;
}

function firstAddress(a: AddressObject | AddressObject[] | undefined): { address: string | null; name: string | null } {
  const obj = Array.isArray(a) ? a[0] : a;
  const v = obj?.value?.[0];
  return { address: v?.address?.toLowerCase() ?? null, name: v?.name || null };
}

/** Parses raw RFC 822 source into our InboundMail shape. */
export async function parseRaw(source: Buffer | string): Promise<InboundMail> {
  const p = await simpleParser(source, { skipImageLinks: true, skipTextToHtml: true });
  const headers: Record<string, string> = {};
  for (const line of p.headerLines ?? []) {
    const key = line.key.toLowerCase();
    if (!(key in headers)) headers[key] = line.line.slice(line.line.indexOf(":") + 1).trim();
  }
  const from = firstAddress(p.from);
  const to = firstAddress(p.to);
  // Bounce reports carry the failed address and original headers in non-text parts.
  const reportText = (p.attachments ?? [])
    .filter((a) => /^(message\/delivery-status|text\/rfc822-headers|message\/rfc822|message\/global-delivery-status)$/i.test(a.contentType))
    .map((a) => a.content.toString("utf8").slice(0, 20_000))
    .join("\n");
  const refs = Array.isArray(p.references) ? p.references : p.references ? p.references.split(/\s+/) : [];
  return {
    messageId: p.messageId ?? null,
    inReplyTo: p.inReplyTo?.trim() || null,
    references: refs.filter(Boolean),
    fromAddress: from.address,
    fromName: from.name,
    toAddress: to.address,
    subject: p.subject ?? "",
    text: p.text ?? "",
    html: typeof p.html === "string" ? p.html : null,
    date: p.date ?? null,
    headers,
    contentType: (headers["content-type"] ?? "").split(";")[0]?.trim().toLowerCase() || null,
    reportText: reportText || undefined,
  };
}

/**
 * Gmail over IMAP with the same App password as SMTP. The mailbox is opened
 * READ-ONLY (EXAMINE) and bodies are fetched with BODY.PEEK, so messages are never
 * marked as read, moved or changed.
 */
export function createImapSource(opts: { user: string; pass: string }): InboxSource {
  return {
    async fetchNew(cursor, { sinceDays, limit }) {
      const client = new ImapFlow({
        host: "imap.gmail.com",
        port: 993,
        secure: true,
        auth: { user: opts.user, pass: opts.pass.replace(/\s+/g, "") },
        logger: false,
        socketTimeout: 60_000,
      });
      await client.connect();
      try {
        const box = await client.mailboxOpen("INBOX", { readOnly: true });
        const uidValidity = BigInt(box.uidValidity);
        const fresh = cursor.uidValidity === null || cursor.uidValidity !== uidValidity;

        let uids: number[];
        if (fresh) {
          // First run (or mailbox reset): look back a fixed window instead of the whole history.
          const since = new Date(Date.now() - sinceDays * 86_400_000);
          uids = ((await client.search({ since }, { uid: true })) || []) as number[];
        } else {
          uids = ((await client.search({ uid: `${cursor.lastUid + 1}:*` }, { uid: true })) || []) as number[];
          uids = uids.filter((u) => u > cursor.lastUid); // "N:*" returns the last message even if N > max
        }
        uids.sort((a, b) => a - b);
        uids = uids.slice(0, limit);

        const messages: FetchedMessage[] = [];
        if (uids.length) {
          for await (const msg of client.fetch(uids, { uid: true, source: true }, { uid: true })) {
            if (msg.source) messages.push({ uid: msg.uid, mail: await parseRaw(msg.source) });
          }
        }
        messages.sort((a, b) => a.uid - b.uid);
        return { uidValidity, messages };
      } finally {
        await client.logout().catch(() => undefined);
      }
    },
  };
}
