import { z } from "zod";
import { CHANNELS, LEAD_SOURCES, LEAD_STATUSES, LEAD_TYPES, LOGGABLE_ACTIVITIES } from "@/features/leads/constants";

/**
 * Raw lead input from forms / inline edits. Free-text identifiers (email, Instagram,
 * website, phone, country) are normalized and validated server-side in fields.ts.
 * No `.default()`s here: Zod 4 applies defaults inside `.partial()`, which would turn
 * a one-field patch into a full overwrite.
 */
const optionalText = (max: number) => z.string().trim().max(max).nullable().optional();
const dateInput = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD")
  .nullable()
  .optional();
const nonNegative = (int: boolean) =>
  (int ? z.number().int() : z.number()).min(0).max(1_000_000_000).nullable().optional();

export const leadFieldsSchema = z.object({
  businessName: z.string().trim().min(1, "Business name is required").max(200),
  type: z.enum(LEAD_TYPES),
  country: optionalText(80),
  contactPerson: optionalText(120),
  instagram: optionalText(200),
  email: optionalText(254),
  website: optionalText(500),
  phone: optionalText(40),
  followers: nonNegative(true),
  productInterest: optionalText(200),
  estimatedQty: nonNegative(true),
  quotedPriceUsd: nonNegative(false),
  source: z.enum(LEAD_SOURCES),
  primaryChannel: z.enum(CHANNELS).nullable().optional(),
  status: z.enum(LEAD_STATUSES),
  lostReason: optionalText(300),
  tags: z.array(z.string().trim().toLowerCase().min(1).max(40)).max(30),
  notes: optionalText(10_000),
  personalLine: optionalText(1_000),
  firstContactAt: dateInput,
  nextFollowUpAt: dateInput,
  doNotContact: z.boolean(),
});

export const leadCreateSchema = leadFieldsSchema.partial().required({ businessName: true });
export const leadPatchSchema = leadFieldsSchema.partial();

export type LeadFieldsInput = z.infer<typeof leadFieldsSchema>;
export type LeadCreateInput = z.infer<typeof leadCreateSchema>;
export type LeadPatchInput = z.infer<typeof leadPatchSchema>;
export type LeadField = keyof LeadFieldsInput;

export const idsSchema = z.array(z.string().min(1)).min(1, "Select at least one lead").max(2_000);

export const logActivitySchema = z.object({
  type: z.enum(LOGGABLE_ACTIVITIES),
  content: z.string().trim().max(5_000).optional(),
});

export const tagSchema = z.string().trim().toLowerCase().min(1, "Enter a tag").max(40);
