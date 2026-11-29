import { parseHashtags, POST_TYPE_LABEL } from "@/features/content/model";
import type { PostType } from "@prisma/client";

/** Instagram caption prompt and output parsing. Pure. */
export function captionPrompt(i: { page: string; description: string | null; type: PostType; product: string; notes: string }) {
  return {
    system:
      `You write Instagram captions for @${i.page}${i.description ? ` (${i.description})` : ""}, a Pakistani manufacturer ` +
      `selling to businesses abroad (gyms, brands, shops). Write a short, natural caption (2–4 sentences) for a ` +
      `${POST_TYPE_LABEL[i.type].toLowerCase()} post, ending with a soft call to action to DM for wholesale or custom orders. ` +
      `Use only the facts given; don't invent prices, numbers or claims. At most 2 emojis. ` +
      `Then on the last line write 10–15 relevant hashtags, separated by spaces. No other text.`,
    prompt: [i.product.trim() && `Product: ${i.product.trim()}`, i.notes.trim() && `Notes: ${i.notes.trim().slice(0, 2000)}`].filter(Boolean).join("\n"),
  };
}

/** Splits the model's answer into caption and hashtags (trailing lines made of #tags). */
export function cleanCaption(raw: string): { caption: string; hashtags: string } {
  const lines = raw.trim().split("\n");
  const tagLines: string[] = [];
  while (lines.length && /^\s*(hashtags:\s*)?(#[\p{L}\p{N}_]+[\s,]*)+$/iu.test(lines.at(-1)!)) tagLines.unshift(lines.pop()!);
  const caption = lines.join("\n").replace(/^caption:\s*/i, "").trim().replace(/^["“]|["”]$/g, "");
  return { caption, hashtags: parseHashtags(tagLines.join(" ").replace(/hashtags:/i, "")).join(" ") };
}
