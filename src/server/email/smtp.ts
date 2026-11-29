import "server-only";
import nodemailer, { type Transporter } from "nodemailer";
import type SMTPTransport from "nodemailer/lib/smtp-transport";
import { EmailSendError, type EmailProvider, type OutgoingEmail, type SendResult } from "@/server/email/provider";

type Options = { user: string; pass: string } | { transport: Transporter };

/** Gmail SMTP (smtp.gmail.com:465) with an App password. Tests pass their own transport. */
export function createSmtpProvider(options: Options): EmailProvider {
  const transport: Transporter =
    "transport" in options
      ? options.transport
      : nodemailer.createTransport({
          host: "smtp.gmail.com",
          port: 465,
          secure: true,
          // App passwords are shown as "abcd efgh ijkl mnop"; spaces aren't part of it.
          auth: { user: options.user, pass: options.pass.replace(/\s+/g, "") },
          connectionTimeout: 15_000,
          greetingTimeout: 10_000,
          socketTimeout: 30_000,
        } satisfies SMTPTransport.Options);

  return {
    name: "smtp",
    async send(email: OutgoingEmail): Promise<SendResult> {
      try {
        const info = await transport.sendMail({
          from: { name: email.from.name, address: email.from.address },
          to: email.to,
          replyTo: email.replyTo,
          subject: email.subject,
          text: email.text,
          html: email.html,
          headers: email.headers,
          attachments: email.attachments?.map((a) => ({ filename: a.filename, content: Buffer.from(a.content), contentType: a.contentType })),
        });
        return { messageId: info.messageId };
      } catch (error) {
        throw new EmailSendError(friendlySmtpError(error), error);
      }
    },
  };
}

function friendlySmtpError(error: unknown): string {
  const e = error as { code?: string; responseCode?: number; message?: string };
  if (e.code === "EAUTH" || e.responseCode === 535 || e.responseCode === 534) {
    return "Gmail rejected the login. Check SMTP_USER and SMTP_PASS in .env (it must be a 16-character App password, not your normal password).";
  }
  if (e.code === "ECONNECTION" || e.code === "ETIMEDOUT" || e.code === "ESOCKET" || e.code === "EDNS") {
    return "Couldn't reach smtp.gmail.com. Check your internet connection and try again.";
  }
  if (e.responseCode === 550 || e.responseCode === 553) {
    return `The recipient address was rejected: ${e.message ?? "unknown reason"}`;
  }
  if (e.responseCode === 421 || e.responseCode === 454) {
    return "Gmail is temporarily limiting sends from this account. Wait a while and try again.";
  }
  return `Sending failed: ${e.message ?? String(error)}`;
}
