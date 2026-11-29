import "server-only";
import Papa from "papaparse";
import * as XLSX from "xlsx";
import type { RawCell } from "@/features/leads/import/mapping";

export type RawSheet = { name: string; rows: RawCell[][] };

const MAX_ROWS = 5_000;
const MAX_COLS = 60;

function clean(value: unknown): RawCell {
  if (value === null || value === undefined) return null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "boolean") return value ? "TRUE" : "FALSE";
  const s = String(value).trim();
  return s === "" ? null : s;
}

function trimRows(rows: unknown[][]): RawCell[][] {
  return rows.slice(0, MAX_ROWS).map((r) => r.slice(0, MAX_COLS).map(clean));
}

/**
 * Parses CSV / XLSX / XLS / ODS into raw cell grids.
 * Dates stay as Excel serial numbers (cellDates: false) so the parser can't shift them
 * by the server's timezone; mapping.ts converts them to calendar dates.
 * CSV goes through papaparse so SheetJS can't reinterpret "05/03/2026" as a US date.
 */
export function parseSpreadsheet(buffer: ArrayBuffer, fileName: string): RawSheet[] {
  if (/\.(csv|tsv|txt)$/i.test(fileName)) {
    const text = new TextDecoder("utf-8").decode(buffer).replace(/^﻿/, "");
    const result = Papa.parse<string[]>(text, { skipEmptyLines: false });
    return [{ name: fileName.replace(/\.[^.]+$/, ""), rows: trimRows(result.data) }];
  }

  const wb = XLSX.read(buffer, { type: "array", cellDates: false, cellFormula: false, cellHTML: false, cellStyles: false });
  return wb.SheetNames.map((name) => {
    const sheet = wb.Sheets[name];
    const rows = sheet
      ? XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: true, defval: null, blankrows: true })
      : [];
    return { name, rows: trimRows(rows) };
  });
}
