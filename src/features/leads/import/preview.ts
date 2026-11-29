import "server-only";
import { loadCandidates, matchesFor, suppressionLookup } from "@/features/leads/dedupe";
import { isExampleLead, normalizeRow } from "@/features/leads/import/mapping";
import type { ImportInput, PreviewResult, PreviewRow, RowAction } from "@/features/leads/import/types";

/**
 * Dry run: normalizes every row, then classifies it as new / duplicate / invalid.
 * Duplicates are matched on email, Instagram or website domain against ALL workspaces
 * and against earlier rows in the same file. Nothing is written.
 * The commit step calls this again server-side, so client edits can't skip checks.
 */
export async function buildPreview(input: ImportInput, tz: string): Promise<PreviewResult> {
  const normalized = input.sheets.flatMap((sheet) =>
    sheet.rows.map((row) => ({
      key: `${sheet.index}:${row.rowNumber}`,
      sheet,
      rowNumber: row.rowNumber,
      ...normalizeRow(row.cells, sheet.mapping, tz),
    })),
  );

  const valid = normalized.filter((r) => r.errors.length === 0);
  const [candidates, isSuppressed] = await Promise.all([
    loadCandidates(valid.map((r) => r.data)),
    suppressionLookup(valid.map((r) => r.data)),
  ]);

  // First occurrence of each key in the file, for in-file duplicates.
  const seen = new Map<string, { key: string; sheetName: string; rowNumber: number }>();

  const rows: PreviewRow[] = normalized.map((r) => {
    const invalid = r.errors.length > 0;
    const isExample = !invalid && isExampleLead(r.data.businessName);
    const dbMatches = invalid
      ? []
      : matchesFor(r.data, candidates).map(({ id, businessName, workspaceHandle, workspaceSlug, matchedOn }) => ({
          id,
          businessName,
          workspaceHandle,
          workspaceSlug,
          matchedOn,
        }));

    let fileMatch: PreviewRow["fileMatch"] = null;
    if (!invalid) {
      const keys = [
        r.data.email && `e:${r.data.email}`,
        r.data.instagram && `i:${r.data.instagram}`,
        r.data.websiteDomain && `d:${r.data.websiteDomain}`,
      ].filter((k): k is string => Boolean(k));
      for (const k of keys) {
        const first = seen.get(k);
        if (first && !fileMatch) fileMatch = first;
      }
      const self = { key: r.key, sheetName: r.sheet.name, rowNumber: r.rowNumber };
      for (const k of keys) if (!seen.has(k)) seen.set(k, self);
    }

    const kind: PreviewRow["kind"] = invalid ? "invalid" : dbMatches.length || fileMatch ? "duplicate" : "new";
    const defaultAction: RowAction = kind === "new" && !isExample ? "create" : "skip";

    return {
      key: r.key,
      sheetIndex: r.sheet.index,
      sheetName: r.sheet.name,
      rowNumber: r.rowNumber,
      workspaceId: r.sheet.workspaceId,
      kind,
      isExample,
      suppressed: invalid ? null : isSuppressed(r.data),
      data: r.data,
      warnings: r.warnings,
      errors: r.errors,
      dbMatches,
      fileMatch,
      defaultAction,
    };
  });

  return {
    rows,
    counts: {
      new: rows.filter((r) => r.kind === "new").length,
      duplicate: rows.filter((r) => r.kind === "duplicate").length,
      invalid: rows.filter((r) => r.kind === "invalid").length,
      example: rows.filter((r) => r.isExample).length,
      suppressed: rows.filter((r) => r.suppressed).length,
    },
  };
}
