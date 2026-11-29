import { z } from "zod";
import { IMPORT_FIELDS, type ColumnMapping, type ImportLeadData, type RawCell } from "@/features/leads/import/mapping";

/** Client-safe types and schemas shared by the import wizard and its server actions. */

export type AnalyzedSheet = {
  index: number;
  name: string;
  /** Detected lead tab (has a header row with a business-name column). */
  isLeadSheet: boolean;
  /** 1-based, as shown in Excel */
  headerRowNumber: number | null;
  headers: string[];
  mapping: ColumnMapping;
  suggestedWorkspaceId: string | null;
  rows: { rowNumber: number; cells: RawCell[] }[];
  skippedEmptyRows: number;
};

export type AnalyzeResult = { fileName: string; sheets: AnalyzedSheet[] };

const fieldKeys = Object.keys(IMPORT_FIELDS) as [keyof typeof IMPORT_FIELDS, ...(keyof typeof IMPORT_FIELDS)[]];

export const importInputSchema = z.object({
  fileName: z.string().max(255),
  sheets: z
    .array(
      z.object({
        index: z.number().int().min(0),
        name: z.string().max(255),
        workspaceId: z.string().min(1),
        mapping: z.array(z.enum(fieldKeys).nullable()).max(60),
        rows: z
          .array(
            z.object({
              rowNumber: z.number().int().positive(),
              cells: z.array(z.union([z.string().max(10_000), z.number(), z.null()])).max(60),
            }),
          )
          .max(5_000),
      }),
    )
    .min(1)
    .max(20),
});
export type ImportInput = z.infer<typeof importInputSchema>;

export type RowAction = "create" | "merge" | "skip";

export const commitInputSchema = importInputSchema.extend({
  decisions: z.record(
    z.string(),
    z.object({ action: z.enum(["create", "merge", "skip"]), mergeIntoId: z.string().optional() }),
  ),
});
export type CommitInput = z.infer<typeof commitInputSchema>;

export type PreviewMatch = {
  id: string;
  businessName: string;
  workspaceHandle: string;
  workspaceSlug: string;
  matchedOn: ("email" | "instagram" | "domain")[];
};

export type PreviewRow = {
  key: string; // `${sheetIndex}:${rowNumber}`
  sheetIndex: number;
  sheetName: string;
  rowNumber: number;
  workspaceId: string;
  kind: "new" | "duplicate" | "invalid";
  isExample: boolean;
  suppressed: { reason: string; on: "email" | "domain"; value: string } | null;
  data: ImportLeadData;
  warnings: string[];
  errors: string[];
  dbMatches: PreviewMatch[];
  fileMatch: { key: string; sheetName: string; rowNumber: number } | null;
  defaultAction: RowAction;
};

export type PreviewResult = {
  rows: PreviewRow[];
  counts: { new: number; duplicate: number; invalid: number; example: number; suppressed: number };
};

export type CommitResult = { created: number; merged: number; skipped: number };
