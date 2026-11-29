import nodemailer from "nodemailer";
import { describe, expect, it } from "vitest";
import { buildEmailParts, renderTemplate, sendBlock, type TemplateVars } from "@/features/email/render";
import { createSmtpProvider } from "@/server/email/smtp";

const VARS: TemplateVars = {
  contactPerson: "James",
  businessName: "Iron Fist Boxing",
  productInterest: "boxing gloves",
  personalLine: "Loved your fight-night reel.",
  signature: "TheHunar\nSialkot, Pakistan",
};
const TEMPLATE = {
  subject: "{{productInterest}} for {{businessName}}",
  body: "Hi {{contactPerson}},\n\n{{personalLine}}\n\nWe make {{productInterest}}.\n\n{{signature}}",
};

describe("renderTemplate", () => {
  it("fills every variable", () => {
    const r = renderTemplate(TEMPLATE, VARS);
    expect(r.subject).toBe("boxing gloves for Iron Fist Boxing");
    expect(r.body).toBe("Hi James,\n\nLoved your fight-night reel.\n\nWe make boxing gloves.\n\nTheHunar\nSialkot, Pakistan");
    expect(r.warnings).toEqual([]);
    expect(r.blockers).toEqual([]);
    expect(r.used.sort()).toEqual(["businessName", "contactPerson", "personalLine", "productInterest", "signature"]);
  });

  it('falls back to "there" for an empty contact person, with a warning', () => {
    const r = renderTemplate(TEMPLATE, { ...VARS, contactPerson: "  " });
    expect(r.body.startsWith("Hi there,")).toBe(true);
    expect(r.warnings).toEqual(["Contact person is empty — using “there”."]);
    expect(r.blockers).toEqual([]);
  });

  it("warns on other empty variables but still renders", () => {
    const r = renderTemplate(TEMPLATE, { ...VARS, productInterest: null });
    expect(r.subject).toBe("for Iron Fist Boxing");
    expect(r.warnings).toEqual(["Product interest ({{productInterest}}) is empty for this lead."]);
  });

  it("blocks when {{personalLine}} is used but empty, and doesn't leave a blank gap", () => {
    const r = renderTemplate(TEMPLATE, { ...VARS, personalLine: "" });
    expect(r.blockers[0]).toMatch(/personalLine\}\} is empty/);
    expect(r.body).not.toMatch(/\n{3,}/);
  });

  it("does not block on an empty personalLine the template doesn't use", () => {
    const r = renderTemplate({ subject: "Hi", body: "Hello {{contactPerson}}" }, { ...VARS, personalLine: "" });
    expect(r.blockers).toEqual([]);
  });

  it("blocks unknown variables and leaves them visible", () => {
    const r = renderTemplate({ subject: "Hi {{firstName}}", body: "x" }, VARS);
    expect(r.blockers).toEqual(["Unknown variable {{firstName}} — fix or remove it."]);
    expect(r.subject).toBe("Hi {{firstName}}");
  });

  it("blocks an empty subject or body", () => {
    expect(renderTemplate({ subject: " ", body: "x" }, VARS).blockers).toContain("Subject is empty.");
    expect(renderTemplate({ subject: "x", body: "\n" }, VARS).blockers).toContain("Body is empty.");
  });
});

describe("buildEmailParts", () => {
  const unsub = 'Not relevant? Just reply "stop" and I won\'t email again.';

  it("appends the unsubscribe line to both parts", () => {
    const { text, html } = buildEmailParts("Hi James,\n\nThanks.", unsub);
    expect(text).toBe(`Hi James,\n\nThanks.\n\n${unsub}`);
    expect(html).toContain("Not relevant? Just reply &quot;stop&quot; and I won&#39;t email again.");
  });

  it("produces plain-looking HTML: paragraphs, escaped, no images or links", () => {
    const { html } = buildEmailParts('Hi <b>James</b> & co,\nline two\n\nhttps://thehunar.pk <img src="x">', unsub);
    expect(html).toContain('<p style="margin:0 0 14px 0">Hi &lt;b&gt;James&lt;/b&gt; &amp; co,<br>line two</p>');
    expect(html).not.toMatch(/<img|<a\s|<script|url\(/i);
    expect(html).toContain("&lt;img src=&quot;x&quot;&gt;");
  });
});

describe("sendBlock", () => {
  const ok = { email: "a@b.com", doNotContact: false, emailBounced: false };
  it("explains each reason", () => {
    expect(sendBlock({ ...ok, email: null }, null)?.code).toBe("NO_EMAIL");
    expect(sendBlock({ ...ok, doNotContact: true }, null)?.code).toBe("DO_NOT_CONTACT");
    expect(sendBlock({ ...ok, emailBounced: true }, null)?.code).toBe("BOUNCED");
    const s = sendBlock(ok, { reason: "UNSUBSCRIBED", on: "email", value: "a@b.com" });
    expect(s).toMatchObject({ code: "SUPPRESSED" });
    expect(s?.message).toContain("a@b.com is on the suppression list (unsubscribed)");
    expect(sendBlock(ok, null)).toBeNull();
  });
});

describe("SMTP provider (real nodemailer pipeline, captured instead of sent)", () => {
  it("builds a multipart text+html email with the workspace From name, Reply-To and List-Unsubscribe", async () => {
    const transport = nodemailer.createTransport({ streamTransport: true, buffer: true, newline: "unix" });
    const provider = createSmtpProvider({ transport });
    const { text, html } = buildEmailParts("Hi James,\n\nThanks.", "Reply stop to opt out.");

    let raw = "";
    const original = transport.sendMail.bind(transport);
    transport.sendMail = (async (mail: Parameters<typeof original>[0]) => {
      const info = (await original(mail)) as unknown as { message: Buffer; messageId: string };
      raw = info.message.toString();
      return info;
    }) as typeof transport.sendMail;

    const res = await provider.send({
      from: { name: "TheHunar Leather", address: "thehunar.official@gmail.com" },
      to: "mike@northsidemoto.com",
      replyTo: "thehunar.official@gmail.com",
      subject: "Leather jackets for Northside Moto Co.",
      text,
      html,
      headers: { "List-Unsubscribe": "<mailto:thehunar.official@gmail.com?subject=unsubscribe>" },
    });

    expect(res.messageId).toMatch(/^<.+@.+>$/);
    expect(raw).toMatch(/^From: TheHunar Leather <thehunar\.official@gmail\.com>$/m);
    expect(raw).toMatch(/^Reply-To: thehunar\.official@gmail\.com$/m);
    expect(raw).toMatch(/^To: mike@northsidemoto\.com$/m);
    expect(raw).toMatch(/^List-Unsubscribe: <mailto:thehunar\.official@gmail\.com\?subject=unsubscribe>$/m);
    expect(raw).toMatch(/Content-Type: multipart\/alternative/);
    expect(raw).toMatch(/Content-Type: text\/plain/);
    expect(raw).toMatch(/Content-Type: text\/html/);
    expect(raw).not.toMatch(/<img|Content-Type: image\//i);
  });

  it("turns a Gmail auth failure into an actionable message", async () => {
    const provider = createSmtpProvider({
      transport: { sendMail: async () => Promise.reject(Object.assign(new Error("Invalid login"), { code: "EAUTH", responseCode: 535 })) } as never,
    });
    await expect(
      provider.send({ from: { name: "x", address: "a@b.com" }, to: "c@d.com", replyTo: "a@b.com", subject: "s", text: "t", html: "h" }),
    ).rejects.toThrow(/App password/);
  });
});
