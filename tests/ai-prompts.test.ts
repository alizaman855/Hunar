import { describe, expect, it } from "vitest";
import { cleanFirstLine, cleanReplyDraft, firstLinePrompt, replyDraftPrompt } from "@/features/ai/prompts";
import { buildEmailParts } from "@/features/email/render";

describe("AI prompts", () => {
  it("first line prompt uses only stored lead fields and skips empty ones", () => {
    const p = firstLinePrompt({ businessName: "Iron Gym", website: null, instagram: "irongym", productInterest: "gloves", notes: null, workspaceName: "TheHunar" });
    expect(p.prompt).toBe("Business name: Iron Gym\nInstagram: @irongym\nProduct they might want: gloves");
    expect(p.system).toContain("never invent");
  });

  it("reply prompt includes the templates and the customer's email", () => {
    const p = replyDraftPrompt({
      workspaceName: "TheHunar",
      lead: { businessName: "Iron Gym", contactPerson: "Sam", productInterest: null },
      inbound: { subject: "MOQ?", text: "What's your MOQ?" },
      templates: [{ name: "Pricing", body: "MOQ 50" }],
    });
    expect(p.prompt).toContain("What's your MOQ?");
    expect(p.prompt).toContain("### Pricing\nMOQ 50");
    expect(p.system).toContain("{{signature}}");
  });

  it("cleans a first line down to one unquoted sentence", () => {
    expect(cleanFirstLine('First line: "Love the new gloves drop."\n\nHope that helps')).toBe("Love the new gloves drop.");
    expect(cleanFirstLine("  “Nice reel.”  ")).toBe("Nice reel.");
  });

  it("reply drafts drop a Subject line and always end with the signature placeholder", () => {
    expect(cleanReplyDraft("Subject: Re: hi\n\nHi {{contactPerson}},\n\nThanks.")).toBe("Hi {{contactPerson}},\n\nThanks.\n\n{{signature}}");
    expect(cleanReplyDraft("Hi,\n\n{{signature}}")).toBe("Hi,\n\n{{signature}}");
  });
});

describe("unsubscribe line", () => {
  it("is the last thing in both the text and HTML parts", () => {
    const { text, html } = buildEmailParts("Hi Sam,\n\nBody.\n\nTheHunar", 'Not relevant? Just reply "stop" and I won\'t email again.');
    expect(text.endsWith('Not relevant? Just reply "stop" and I won\'t email again.')).toBe(true);
    expect(html).toMatch(/Just reply &quot;stop&quot; and I won&#39;t email again\.<\/p>\n<\/div><\/body><\/html>$/);
  });
});
