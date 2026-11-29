import { describe, expect, it } from "vitest";
import { bounceDetails, isAutoReply, isBounce, isBulk, isOptOut, snippet, stripQuoted } from "@/server/inbox/classify";
import { parseRaw } from "@/server/inbox/source";

const REPLY = [
  "From: James Smith <james@ironfist.co.uk>",
  "To: thehunar.official@gmail.com",
  "Subject: Re: boxing gloves for Iron Fist Boxing",
  "Message-ID: <reply-1@mail.ironfist.co.uk>",
  "In-Reply-To: <orig-1@gmail.com>",
  "References: <orig-1@gmail.com>",
  "Date: Tue, 01 Dec 2026 10:00:00 +0000",
  "Content-Type: text/plain; charset=utf-8",
  "",
  "Hi, yes please send the price sheet for 12oz.",
  "",
  "On Mon, 30 Nov 2026 at 09:00, TheHunar <thehunar.official@gmail.com> wrote:",
  "> Hi James,",
  "> Not relevant? Just reply \"stop\" and I won't email again.",
].join("\r\n");

const GMAIL_BOUNCE = [
  "From: Mail Delivery Subsystem <mailer-daemon@googlemail.com>",
  "To: thehunar.official@gmail.com",
  "Subject: Delivery Status Notification (Failure)",
  "Message-ID: <dsn-1@mx.google.com>",
  "X-Failed-Recipients: nobody@deadbrand.com",
  "MIME-Version: 1.0",
  'Content-Type: multipart/report; report-type=delivery-status; boundary="b1"',
  "",
  "--b1",
  "Content-Type: text/plain; charset=UTF-8",
  "",
  "Address not found",
  "Your message wasn't delivered to nobody@deadbrand.com because the address couldn't be found.",
  "--b1",
  "Content-Type: message/delivery-status",
  "",
  "Final-Recipient: rfc822; nobody@deadbrand.com",
  "Action: failed",
  "Status: 5.1.1",
  "Diagnostic-Code: smtp; 550 5.1.1 The email account that you tried to reach does not exist.",
  "--b1",
  "Content-Type: text/rfc822-headers",
  "",
  "Message-ID: <orig-bounced@gmail.com>",
  "Subject: Leather jackets for Dead Brand",
  "--b1--",
].join("\r\n");

describe("parseRaw + classification", () => {
  it("parses a reply and keeps only the new text", async () => {
    const mail = await parseRaw(REPLY);
    expect(mail).toMatchObject({
      messageId: "<reply-1@mail.ironfist.co.uk>",
      inReplyTo: "<orig-1@gmail.com>",
      references: ["<orig-1@gmail.com>"],
      fromAddress: "james@ironfist.co.uk",
      fromName: "James Smith",
      subject: "Re: boxing gloves for Iron Fist Boxing",
    });
    expect(stripQuoted(mail.text)).toBe("Hi, yes please send the price sheet for 12oz.");
    expect(snippet(mail.text)).toBe("Hi, yes please send the price sheet for 12oz.");
    // "stop" only appears in the quoted original → not an opt-out
    expect(isOptOut(mail)).toBe(false);
    expect(isBounce(mail)).toBe(false);
    expect(isBulk(mail)).toBe(false);
    expect(isAutoReply(mail)).toBe(false);
  });

  it("recognises a Gmail bounce and extracts recipient, original Message-ID and reason", async () => {
    const mail = await parseRaw(GMAIL_BOUNCE);
    expect(isBounce(mail)).toBe(true);
    const d = bounceDetails(mail);
    expect(d.recipients).toContain("nobody@deadbrand.com");
    expect(d.messageIds).toContain("<orig-bounced@gmail.com>");
    expect(d.reason).toMatch(/550 5\.1\.1/);
  });
});

describe("opt-out detection", () => {
  const optOut = (text: string, subject = "Re: hello") => isOptOut({ text, subject });
  it.each(["Please stop emailing me.", "unsubscribe", "Remove me from your list", "Not interested, thanks", "STOP", "no thanks"])(
    "detects %j",
    (text) => expect(optOut(text)).toBe(true),
  );
  it.each(["Can you send prices?", "We stock boxing gloves", "Stopwatch style timer?"])("ignores %j", (text) =>
    expect(optOut(text)).toBe(false),
  );
  it("detects the mail app's unsubscribe button (subject)", () => {
    expect(optOut("", "unsubscribe")).toBe(true);
  });
});

describe("bulk / auto-reply / bounce heuristics", () => {
  const base = { headers: {} as Record<string, string>, fromAddress: "james@ironfist.co.uk", subject: "Re: hi", contentType: "text/plain" };
  it("treats newsletters and notifications as bulk", () => {
    expect(isBulk({ ...base, headers: { "list-unsubscribe": "<mailto:x>" } })).toBe(true);
    expect(isBulk({ ...base, headers: { precedence: "bulk" } })).toBe(true);
    expect(isBulk({ ...base, fromAddress: "no-reply@accounts.google.com" })).toBe(true);
    expect(isBulk(base)).toBe(false);
  });
  it("recognises out-of-office replies", () => {
    expect(isAutoReply({ ...base, headers: { "auto-submitted": "auto-replied" } })).toBe(true);
    expect(isAutoReply({ ...base, subject: "Out of Office: back Monday" })).toBe(true);
    expect(isAutoReply({ ...base, headers: { "auto-submitted": "no" } })).toBe(false);
  });
  it("recognises bounces by sender or subject", () => {
    expect(isBounce({ ...base, fromAddress: "postmaster@outlook.com" })).toBe(true);
    expect(isBounce({ ...base, subject: "Undeliverable: Leather jackets" })).toBe(true);
    expect(isBounce(base)).toBe(false);
  });
  it("strips Outlook-style quoted blocks", () => {
    expect(stripQuoted("Sounds good.\n\nFrom: TheHunar <x@y>\nSent: Monday\nunsubscribe")).toBe("Sounds good.");
  });
});
