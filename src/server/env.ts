import "server-only";
import { z } from "zod";

/**
 * Server environment, validated once on first access.
 * Variables for features not built yet are optional; each phase tightens its own.
 */
const csv = z
  .string()
  .default("")
  .transform((s) =>
    s
      .split(",")
      .map((v) => v.trim().toLowerCase())
      .filter(Boolean),
  );

const optional = z
  .string()
  .optional()
  .transform((v) => (v && v.trim() ? v.trim() : undefined));

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  APP_URL: z.url().default("http://localhost:3000"),

  DATABASE_URL: z.string().min(1),
  DIRECT_URL: optional,

  AUTH_SECRET: z.string().min(16, "AUTH_SECRET must be at least 16 chars (run `npx auth secret`)"),
  AUTH_GOOGLE_ID: z.string().min(1),
  AUTH_GOOGLE_SECRET: z.string().min(1),
  ALLOWED_EMAILS: csv,

  // Cron (QStash + manual bearer)
  CRON_SECRET: optional,
  QSTASH_TOKEN: optional,
  QSTASH_CURRENT_SIGNING_KEY: optional,
  QSTASH_NEXT_SIGNING_KEY: optional,

  // Email (phase 3–4)
  SMTP_USER: optional,
  SMTP_PASS: optional,
  RESEND_API_KEY: optional,
  EMAIL_PROVIDER: z.enum(["smtp", "resend"]).default("smtp"),

  // AI (phase 5)
  AI_PROVIDER: z.enum(["anthropic", "openai"]).default("anthropic"),
  AI_API_KEY: optional,
  AI_MODEL: optional,

  // Storage (phase 6–7)
  BLOB_READ_WRITE_TOKEN: optional,
});

export type Env = z.infer<typeof schema>;

let cached: Env | undefined;

export function env(): Env {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `  • ${i.path.join(".")}: ${i.message}`).join("\n");
    throw new Error(`Invalid environment variables:\n${issues}`);
  }
  cached = parsed.data;
  return cached;
}
