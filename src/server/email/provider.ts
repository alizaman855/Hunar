/** Provider-agnostic outgoing email. Swap SMTP for Resend by changing EMAIL_PROVIDER. */

export type OutgoingEmail = {
  from: { name: string; address: string };
  to: string;
  replyTo: string;
  subject: string;
  text: string;
  html: string;
  headers?: Record<string, string>;
  attachments?: { filename: string; content: Uint8Array; contentType: string }[];
};

export type SendResult = { messageId: string };

export interface EmailProvider {
  readonly name: string;
  send(email: OutgoingEmail): Promise<SendResult>;
}

/** An error with a message that's safe and useful to show in the UI. */
export class EmailSendError extends Error {
  constructor(
    message: string,
    override readonly cause?: unknown,
  ) {
    super(message);
    this.name = "EmailSendError";
  }
}
