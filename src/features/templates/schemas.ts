import { z } from "zod";
import type { TemplateCategory } from "@prisma/client";

export const TEMPLATE_CATEGORIES = ["FIRST_TOUCH", "FOLLOW_UP", "QUOTE", "SAMPLE", "THANK_YOU"] as const satisfies readonly TemplateCategory[];

export const TEMPLATE_CATEGORY_LABEL: Record<TemplateCategory, string> = {
  FIRST_TOUCH: "First touch",
  FOLLOW_UP: "Follow-up",
  QUOTE: "Quote",
  SAMPLE: "Sample",
  THANK_YOU: "Thank you",
};

export const templateSchema = z.object({
  name: z.string().trim().min(1, "Give the template a name").max(100),
  category: z.enum(TEMPLATE_CATEGORIES),
  subject: z.string().trim().min(1, "Subject is required").max(300),
  body: z.string().trim().min(1, "Body is required").max(20_000),
});
export type TemplateInput = z.infer<typeof templateSchema>;
