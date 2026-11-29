"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fail, ok, type ActionResult } from "@/lib/action";
import { db } from "@/server/db";
import { requireUser } from "@/server/auth/guards";
import { getSettings } from "@/server/settings";
import { startSession } from "@/server/auth/session";
import { checkLoginPassword, hashPassword } from "@/server/auth/password";
import { normalizePhone } from "@/features/leads/normalize";

const int = (min: number, max: number) => z.number().int().min(min).max(max);
const errors = (e: z.ZodError) => fail("Check the highlighted fields.", z.flattenError(e).fieldErrors);
const done = () => {
  revalidatePath("/", "layout");
  return ok(undefined);
};

const sendingSchema = z
  .object({
    dailyEmailLimit: int(1, 500),
    sendWindowStartHour: int(0, 23),
    sendWindowEndHour: int(1, 24),
    minGapMinutes: int(1, 120),
    maxGapMinutes: int(1, 120),
    warmupMode: z.boolean(),
    warmupStartVolume: int(1, 500),
    warmupWeeklyIncrement: int(0, 200),
    dryRun: z.boolean(),
  })
  .refine((s) => s.sendWindowStartHour < s.sendWindowEndHour, { path: ["sendWindowEndHour"], message: "Must be after the start hour" })
  .refine((s) => s.minGapMinutes <= s.maxGapMinutes, { path: ["maxGapMinutes"], message: "Must be at least the minimum gap" });
export type SendingInput = z.infer<typeof sendingSchema>;

export async function saveSendingSettings(input: SendingInput): Promise<ActionResult> {
  await requireUser();
  const parsed = sendingSchema.safeParse(input);
  if (!parsed.success) return errors(parsed.error);
  const current = await getSettings();
  await db.settings.update({
    where: { id: 1 },
    data: {
      ...parsed.data,
      // Warm-up counts weeks from when it was switched on.
      warmupStartedAt: parsed.data.warmupMode ? (current.warmupMode && current.warmupStartedAt ? current.warmupStartedAt : new Date()) : null,
    },
  });
  return done();
}

const businessSchema = z.object({
  usdToPkrRate: z.number().finite().min(1).max(10_000),
  businessWhatsapp: z.string().trim().max(40),
  unsubscribeText: z.string().trim().min(1, "Every email needs an unsubscribe line").max(300),
});
export type BusinessInput = z.infer<typeof businessSchema>;

export async function saveBusinessSettings(input: BusinessInput): Promise<ActionResult> {
  await requireUser();
  const parsed = businessSchema.safeParse(input);
  if (!parsed.success) return errors(parsed.error);
  let whatsapp: string | null = null;
  if (parsed.data.businessWhatsapp) {
    const phone = normalizePhone(parsed.data.businessWhatsapp, "PK");
    if (!phone.valid) return fail("Invalid WhatsApp number.", { businessWhatsapp: ["Use a full number, e.g. +92 300 1234567"] });
    whatsapp = phone.value;
  }
  await db.settings.update({ where: { id: 1 }, data: { usdToPkrRate: parsed.data.usdToPkrRate, businessWhatsapp: whatsapp, unsubscribeText: parsed.data.unsubscribeText } });
  return done();
}

const workspaceSchema = z.object({
  fromName: z.string().trim().min(1, "From name is required").max(100),
  defaultSignature: z.string().trim().max(2_000),
  dmDailyLimit: int(0, 500),
});
export type WorkspaceSettingsInput = z.infer<typeof workspaceSchema>;

export async function saveWorkspaceSettings(workspaceId: string, input: WorkspaceSettingsInput): Promise<ActionResult> {
  await requireUser();
  const parsed = workspaceSchema.safeParse(input);
  if (!parsed.success) return errors(parsed.error);
  const { count } = await db.workspace.updateMany({
    where: { id: workspaceId, archived: false },
    data: { fromName: parsed.data.fromName, defaultSignature: parsed.data.defaultSignature || null, dmDailyLimit: parsed.data.dmDailyLimit },
  });
  if (!count) return fail("Workspace not found.");
  return done();
}

const passwordSchema = z
  .object({ current: z.string().min(1, "Enter your current password"), next: z.string().min(8, "At least 8 characters").max(200), confirm: z.string() })
  .refine((p) => p.next === p.confirm, { path: ["confirm"], message: "Doesn't match the new password" });

/** Stores a scrypt hash in Settings, signs out every other session, keeps this one signed in. */
export async function changePassword(input: z.infer<typeof passwordSchema>): Promise<ActionResult> {
  await requireUser();
  const parsed = passwordSchema.safeParse(input);
  if (!parsed.success) return errors(parsed.error);
  if (!(await checkLoginPassword(parsed.data.current))) return fail("Current password is wrong.", { current: ["Wrong password"] });
  const updated = await db.settings.update({
    where: { id: 1 },
    data: { passwordHash: await hashPassword(parsed.data.next), sessionEpoch: { increment: 1 } },
  });
  await startSession(updated.sessionEpoch);
  return ok(undefined);
}
