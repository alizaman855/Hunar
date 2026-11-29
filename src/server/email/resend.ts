import "server-only";
import { EmailSendError, type EmailProvider, type OutgoingEmail, type SendResult } from "@/server/email/provider";

/** Resend (https://resend.com) for when a custom domain is set up. Not used yet. */
export function createResendProvider(apiKey: string): EmailProvider {
  return {
    name: "resend",
    async send(email: OutgoingEmail): Promise<SendResult> {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from: `${email.from.name} <${email.from.address}>`,
          to: [email.to],
          reply_to: email.replyTo,
          subject: email.subject,
          text: email.text,
          html: email.html,
          headers: email.headers,
          ...(email.attachments?.length
            ? { attachments: email.attachments.map((a) => ({ filename: a.filename, content: Buffer.from(a.content).toString("base64") })) }
            : {}),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
      if (!res.ok || !data.id) throw new EmailSendError(`Resend rejected the email: ${data.message ?? res.statusText}`);
      return { messageId: `<${data.id}@resend.dev>` };
    },
  };
}
