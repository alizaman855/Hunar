import "server-only";
import { createHash } from "node:crypto";
import Anthropic from "@anthropic-ai/sdk";
import OpenAI from "openai";
import type { AiKind } from "@prisma/client";
import { Prisma } from "@prisma/client";
import { db } from "@/server/db";
import { env } from "@/server/env";

/**
 * Optional AI helpers (first lines, reply drafts). Everything works without a key:
 * pages check isAiConfigured() and hide the AI buttons.
 *
 *   AI_PROVIDER=anthropic|openai   AI_API_KEY=...   AI_MODEL=(optional override)
 */

const DEFAULT_MODEL = { anthropic: "claude-opus-5-5", openai: "gpt-5-mini" } as const;
// Models that accept the server-side refusal fallback (Haiku doesn't).
const FALLBACK_MODELS = /^claude-(opus-5|fable-5|sonnet-5-5)/;

export type AiRequest = { system: string; prompt: string };
export type AiClient = { provider: string; model: string; complete(req: AiRequest): Promise<string> };

export class AiError extends Error {}

let override: AiClient | null = null;
/** Tests only. */
export function setAiClientForTests(client: AiClient | null) {
  override = client;
}

export function isAiConfigured(): boolean {
  return Boolean(override || env().AI_API_KEY);
}

function getClient(): AiClient {
  if (override) return override;
  const { AI_PROVIDER: provider, AI_API_KEY: apiKey, AI_MODEL } = env();
  if (!apiKey) throw new AiError("Add an API key in .env to enable AI.");
  const model = AI_MODEL ?? DEFAULT_MODEL[provider];

  if (provider === "openai") {
    const client = new OpenAI({ apiKey });
    return {
      provider,
      model,
      async complete({ system, prompt }) {
        const res = await client.chat.completions.create({
          model,
          messages: [
            { role: "system", content: system },
            { role: "user", content: prompt },
          ],
        });
        return res.choices[0]?.message?.content ?? "";
      },
    };
  }

  const client = new Anthropic({ apiKey });
  return {
    provider,
    model,
    async complete({ system, prompt }) {
      const res = await client.beta.messages.create({
        model,
        max_tokens: 16000,
        system,
        messages: [{ role: "user", content: prompt }],
        // Short copywriting: low effort keeps it fast and cheap.
        output_config: { effort: "low" },
        ...(FALLBACK_MODELS.test(model) ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const } : {}),
      });
      if (res.stop_reason === "refusal") throw new AiError("The AI declined this request. Write it yourself or rephrase the notes.");
      return res.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("").trim();
    },
  };
}

function describe(error: unknown): string {
  if (error instanceof AiError) return error.message;
  if (error instanceof Anthropic.AuthenticationError || error instanceof OpenAI.AuthenticationError) {
    return "The AI API key was rejected. Check AI_API_KEY and AI_PROVIDER in .env.";
  }
  if (error instanceof Anthropic.RateLimitError || error instanceof OpenAI.RateLimitError) {
    return "The AI provider is rate limiting requests. Try again in a minute.";
  }
  if (error instanceof Anthropic.APIError || error instanceof OpenAI.APIError) {
    return `AI request failed (${error.status ?? "network"}): ${error.message}`;
  }
  return `AI request failed: ${error instanceof Error ? error.message : String(error)}`;
}

type Link = { leadId?: string | null; emailMessageId?: string | null };

/**
 * Runs a prompt, caching the output in AiGeneration by sha256(kind, provider, model,
 * inputs) so the same input never costs twice. Returns { text } or { error }.
 */
export async function generateCached(
  kind: AiKind,
  inputs: unknown,
  req: AiRequest,
  link: Link,
  clean: (raw: string) => string = (s) => s.trim(),
): Promise<{ text: string; cached: boolean } | { error: string }> {
  let client: AiClient;
  try {
    client = getClient();
  } catch (error) {
    return { error: describe(error) };
  }
  const inputHash = createHash("sha256")
    .update(JSON.stringify([kind, client.provider, client.model, req.system, req.prompt, inputs]))
    .digest("hex");

  const hit = await db.aiGeneration.findUnique({ where: { inputHash } });
  if (hit) return { text: hit.output, cached: true };

  let text: string;
  try {
    text = clean(await client.complete(req));
  } catch (error) {
    console.error(`[ai] ${kind} failed`, error);
    return { error: describe(error) };
  }
  if (!text) return { error: "The AI returned an empty answer. Try again." };

  try {
    await db.aiGeneration.create({
      data: { kind, inputHash, provider: client.provider, model: client.model, output: text, leadId: link.leadId ?? null, emailMessageId: link.emailMessageId ?? null },
    });
  } catch (error) {
    // Same input generated concurrently: keep the first.
    if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")) throw error;
  }
  return { text, cached: false };
}
