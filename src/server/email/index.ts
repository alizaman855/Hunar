import "server-only";
import { env } from "@/server/env";
import { EmailSendError, type EmailProvider } from "@/server/email/provider";
import { createResendProvider } from "@/server/email/resend";
import { createSmtpProvider } from "@/server/email/smtp";

let override: EmailProvider | null = null;
let cached: EmailProvider | null = null;

/** Tests inject a fake provider; pass null to restore the real one. */
export function setEmailProviderForTests(provider: EmailProvider | null) {
  override = provider;
}

/** The mailbox everything is sent from (and replies go to). */
export function senderAddress(): string {
  return env().SMTP_USER ?? "thehunar.official@gmail.com";
}

export function isEmailConfigured(): boolean {
  if (override) return true;
  const e = env();
  return e.EMAIL_PROVIDER === "resend" ? Boolean(e.RESEND_API_KEY) : Boolean(e.SMTP_USER && e.SMTP_PASS);
}

export function getEmailProvider(): EmailProvider {
  if (override) return override;
  if (cached) return cached;
  const e = env();
  if (e.EMAIL_PROVIDER === "resend") {
    if (!e.RESEND_API_KEY) throw new EmailSendError("RESEND_API_KEY is not set in .env.");
    cached = createResendProvider(e.RESEND_API_KEY);
  } else {
    if (!e.SMTP_USER || !e.SMTP_PASS) {
      throw new EmailSendError("Email isn't set up yet: add the Gmail App password as SMTP_PASS in .env and restart the server.");
    }
    cached = createSmtpProvider({ user: e.SMTP_USER, pass: e.SMTP_PASS });
  }
  return cached;
}
