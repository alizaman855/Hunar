"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import type { Prisma } from "@prisma/client";
import { fail, ok, type ActionResult } from "@/lib/action";
import { db } from "@/server/db";
import { listWorkspaces, requireUser } from "@/server/auth/guards";
import { getBusinessTimezone } from "@/server/settings";
import { LEAD_STATUS_LABEL } from "@/features/leads/constants";
import { mergeLeadData } from "@/features/leads/merge";
import {
  autoMap,
  detectHeaderRow,
  isEmptyRow,
  isLeadHeader,
  matchWorkspaceByName,
  type ImportLeadData,
} from "@/features/leads/import/mapping";
import { parseSpreadsheet } from "@/features/leads/import/parse";
import { buildPreview } from "@/features/leads/import/preview";
import {
  commitInputSchema,
  importInputSchema,
  type AnalyzeResult,
  type AnalyzedSheet,
  type CommitResult,
  type PreviewResult,
} from "@/features/leads/import/types";

const MAX_FILE_BYTES = 8 * 1024 * 1024;

/** Step 1: parse the file, find header rows, suggest column mappings and tab → workspace. */
export async function analyzeImport(formData: FormData): Promise<ActionResult<AnalyzeResult>> {
  await requireUser();
  const file = formData.get("file");
  const fallbackWorkspaceId = String(formData.get("workspaceId") ?? "");
  if (!(file instanceof File) || file.size === 0) return fail("Choose a CSV or Excel file.");
  if (file.size > MAX_FILE_BYTES) return fail("File is larger than 8 MB.");
  if (!/\.(csv|tsv|txt|xlsx|xlsm|xls|ods)$/i.test(file.name)) return fail("Use a .csv, .xlsx, .xls or .ods file.");

  let raw;
  try {
    raw = parseSpreadsheet(await file.arrayBuffer(), file.name);
  } catch (error) {
    console.error("[import] parse failed", error);
    return fail("Couldn't read that file. Is it a valid spreadsheet?");
  }

  const workspaces = await listWorkspaces();
  const single = raw.length === 1;

  const sheets: AnalyzedSheet[] = raw.map((sheet, index) => {
    const detected = detectHeaderRow(sheet.rows);
    const headerIndex = detected ?? 0;
    const headerCells = sheet.rows[headerIndex] ?? [];
    const isLeadSheet = detected !== null && isLeadHeader(headerCells);
    // A lone CSV with unusual headers can still be mapped by hand.
    const importable = isLeadSheet || single;

    const dataRows = importable
      ? sheet.rows.slice(headerIndex + 1).map((cells, i) => ({ rowNumber: headerIndex + 2 + i, cells }))
      : [];
    const nonEmpty = dataRows.filter((r) => !isEmptyRow(r.cells, headerCells));

    const byName = matchWorkspaceByName(sheet.name, workspaces);
    return {
      index,
      name: sheet.name,
      isLeadSheet: importable,
      headerRowNumber: importable ? headerIndex + 1 : null,
      headers: headerCells.map((h) => (h === null ? "" : String(h))),
      mapping: autoMap(headerCells),
      suggestedWorkspaceId: importable ? (byName?.id ?? (single ? fallbackWorkspaceId || null : null)) : null,
      rows: nonEmpty,
      skippedEmptyRows: dataRows.length - nonEmpty.length,
    };
  });

  return ok({ fileName: file.name, sheets });
}

async function validateWorkspaces(ids: string[]) {
  const allowed = new Set((await listWorkspaces()).map((w) => w.id));
  return ids.every((id) => allowed.has(id));
}

/** Step 2: dry run with the confirmed mapping. Writes nothing. */
export async function previewImport(input: unknown): Promise<ActionResult<PreviewResult>> {
  await requireUser();
  const parsed = importInputSchema.safeParse(input);
  if (!parsed.success) return fail("Import data is invalid. Re-upload the file.");
  if (!(await validateWorkspaces(parsed.data.sheets.map((s) => s.workspaceId)))) return fail("Unknown workspace.");

  return ok(await buildPreview(parsed.data, await getBusinessTimezone()));
}

function createData(id: string, workspaceId: string, d: ImportLeadData, doNotContact: boolean): Prisma.LeadCreateManyInput {
  return {
    id,
    workspaceId,
    businessName: d.businessName,
    type: d.type,
    country: d.country,
    contactPerson: d.contactPerson,
    instagram: d.instagram,
    email: d.email,
    website: d.website,
    websiteDomain: d.websiteDomain,
    phone: d.phone,
    followers: d.followers,
    productInterest: d.productInterest,
    estimatedQty: d.estimatedQty,
    quotedPriceUsd: d.quotedPriceUsd,
    source: d.source,
    primaryChannel: d.primaryChannel,
    status: d.status,
    lostReason: d.lostReason,
    tags: d.tags,
    notes: d.notes,
    firstContactAt: d.firstContactAt ? new Date(d.firstContactAt) : null,
    lastContactAt: d.lastContactAt ? new Date(d.lastContactAt) : null,
    nextFollowUpAt: d.nextFollowUpAt ? new Date(d.nextFollowUpAt) : null,
    doNotContact,
  };
}

/**
 * Step 3: apply the per-row decisions. The preview is rebuilt here so duplicate and
 * suppression checks reflect the database at commit time, not at preview time.
 */
export async function commitImport(input: unknown): Promise<ActionResult<CommitResult>> {
  const user = await requireUser();
  const parsed = commitInputSchema.safeParse(input);
  if (!parsed.success) return fail("Import data is invalid. Re-upload the file.");
  const { decisions, ...importInput } = parsed.data;
  if (!(await validateWorkspaces(importInput.sheets.map((s) => s.workspaceId)))) return fail("Unknown workspace.");

  const preview = await buildPreview(importInput, await getBusinessTimezone());
  const source = (sheet: string, row: number) => `${importInput.fileName} › ${sheet}, row ${row}`;

  const creates: Prisma.LeadCreateManyInput[] = [];
  const createNotes: Prisma.ActivityCreateManyInput[] = [];
  const merges: { leadId: string; data: ImportLeadData; origin: string }[] = [];
  let skipped = 0;

  for (const row of preview.rows) {
    const decision = decisions[row.key];
    if (!decision || decision.action === "skip" || row.kind === "invalid") {
      skipped++;
      continue;
    }
    const origin = source(row.sheetName, row.rowNumber);
    if (decision.action === "create") {
      const id = randomUUID();
      creates.push(createData(id, row.workspaceId, row.data, Boolean(row.suppressed)));
      createNotes.push({
        leadId: id,
        type: "NOTE",
        content: `Imported from ${origin}${row.suppressed ? " — on the suppression list, marked Do not contact" : ""}`,
        metadata: { import: { file: importInput.fileName, sheet: row.sheetName, row: row.rowNumber } },
        createdByEmail: user.actor,
      });
    } else {
      const target = row.dbMatches.find((m) => m.id === decision.mergeIntoId);
      if (!target) return fail(`Row ${row.rowNumber} (${row.sheetName}): choose a lead to merge into.`);
      merges.push({ leadId: target.id, data: row.data, origin });
    }
  }

  await db.$transaction(
    async (tx) => {
      if (creates.length) {
        await tx.lead.createMany({ data: creates });
        await tx.activity.createMany({ data: createNotes });
      }

      for (const m of merges) {
        const existing = await tx.lead.findUniqueOrThrow({ where: { id: m.leadId } });
        const patch = mergeLeadData(
          { ...existing, quotedPriceUsd: existing.quotedPriceUsd?.toNumber() ?? null },
          m.data,
        );
        const fields = Object.keys(patch);
        await tx.lead.update({
          where: { id: m.leadId },
          data: { ...patch, ...(patch.status ? { statusChangedAt: new Date() } : {}) },
        });
        const activities: Prisma.ActivityCreateManyInput[] = [
          {
            leadId: m.leadId,
            type: "NOTE",
            content: `Merged from ${m.origin}${fields.length ? ` (updated: ${fields.join(", ")})` : " (nothing new)"}`,
            metadata: { import: { origin: m.origin, fields } },
            createdByEmail: user.actor,
          },
        ];
        if (patch.status) {
          activities.push({
            leadId: m.leadId,
            type: "STATUS_CHANGE",
            content: `${LEAD_STATUS_LABEL[existing.status]} → ${LEAD_STATUS_LABEL[patch.status]}`,
            metadata: { from: existing.status, to: patch.status, via: "import" },
            createdByEmail: user.actor,
          });
        }
        await tx.activity.createMany({ data: activities });
      }
    },
    { timeout: 60_000, maxWait: 10_000 },
  );

  revalidatePath("/[ws]", "layout");
  return ok({ created: creates.length, merged: merges.length, skipped });
}
