import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb, setCharacterSpacing, type PDFFont, type PDFPage } from "pdf-lib";
import { formatUsd } from "@/lib/format";
import { lineTotal, type QuoteItem } from "@/features/sales/money";

export type QuotePdfData = {
  number: string;
  date: string; // already formatted
  validUntil: string | null;
  items: QuoteItem[];
  totalUsd: number;
  terms: string | null;
  brand: { name: string; tagline: string | null; email: string; whatsapp: string | null; instagram: string };
  lead: { businessName: string; contactPerson: string | null; email: string | null; country: string | null; website: string | null };
};

/*
 * Ledger palette for print: charcoal ink on white paper, gold only for the wordmark rule
 * and the total. No fills except one hairline-ruled table, so it prints cleanly in B/W.
 */
const hex = (h: string) => rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
const INK = hex("#1c1a17");
const MUTED = hex("#6b6358");
const RULE = hex("#e3dacb");
const GOLD_RULE = hex("#b8975a");
const GOLD_TEXT = hex("#8a6d35"); // the darker gold that reads on white

/** Fraunces + IBM Plex Sans (SIL OFL), static instances, embedded and subset per PDF. */
const FONT_DIR = path.join(process.cwd(), "src", "features", "quotes", "fonts");
let fontBytes: Promise<[Buffer, Buffer, Buffer]> | null = null;
function loadFonts() {
  fontBytes ??= Promise.all(["Fraunces-SemiBold.ttf", "IBMPlexSans-Regular.ttf", "IBMPlexSans-SemiBold.ttf"].map((f) => readFile(path.join(FONT_DIR, f)))) as Promise<
    [Buffer, Buffer, Buffer]
  >;
  return fontBytes;
}

/** Keep text to Latin-1 so every character has a glyph in the embedded fonts. */
export function pdfSafe(s: string): string {
  return s
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[‐-―]/g, "-")
    .replace(/…/g, "...")
    .replace(/[^\x20-\x7E\xA0-\xFF\n]/g, "?");
}

function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const out: string[] = [];
  for (const para of pdfSafe(text).split("\n")) {
    let line = "";
    for (const word of para.split(/\s+/)) {
      const next = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(next, size) <= width || !line) line = next;
      else {
        out.push(line);
        line = word;
      }
    }
    out.push(line);
  }
  return out;
}

/** A clean one-column A4 quote. Returns the PDF bytes. */
export async function buildQuotePdf(d: QuotePdfData): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  pdf.setTitle(`Quote ${d.number}`);
  pdf.setAuthor(d.brand.name);
  const [frauncesBytes, plexBytes, plexSemiBytes] = await loadFonts();
  const display = await pdf.embedFont(frauncesBytes, { subset: true });
  const regular = await pdf.embedFont(plexBytes, { subset: true });
  const semibold = await pdf.embedFont(plexSemiBytes, { subset: true });

  const W = 595.28;
  const H = 841.89;
  const M = 56;
  let page: PDFPage = pdf.addPage([W, H]);
  let y = H - M;

  const width = (s: string, size: number, font: PDFFont, tracking = 0) => font.widthOfTextAtSize(s, size) + tracking * Math.max(0, s.length - 1);
  const draw = (s: string, x: number, size: number, font: PDFFont, color: ReturnType<typeof rgb>, tracking = 0) => {
    if (tracking) page.pushOperators(setCharacterSpacing(tracking));
    page.drawText(s, { x, y, size, font, color });
    if (tracking) page.pushOperators(setCharacterSpacing(0));
  };
  const text = (s: string, x: number, size = 10, font = regular, color = INK) => draw(pdfSafe(s), x, size, font, color);
  const right = (s: string, xRight: number, size = 10, font = regular, color = INK) => {
    const t = pdfSafe(s);
    draw(t, xRight - width(t, size, font), size, font, color);
  };
  /** Small uppercase label: 7.5pt Plex semibold, tracked 0.08em, muted. */
  const label = (s: string, x: number, align: "left" | "right" = "left") => {
    const t = pdfSafe(s).toUpperCase();
    const tracking = 7.5 * 0.08;
    draw(t, align === "left" ? x : x - width(t, 7.5, semibold, tracking), 7.5, semibold, MUTED, tracking);
  };
  const hairline = (at: number, color = RULE, thickness = 0.5) =>
    page.drawLine({ start: { x: M, y: at }, end: { x: W - M, y: at }, thickness, color });
  const ensure = (needed: number) => {
    if (y - needed < M + 30) {
      page = pdf.addPage([W, H]);
      y = H - M;
    }
  };

  // Header: wordmark with a short gold rule on the left, the quote's number on the right.
  label("Quotation", W - M, "right");
  y -= 22;
  draw(pdfSafe(d.brand.name).toUpperCase(), M, 22, display, INK, 22 * 0.06);
  right(d.number, W - M, 16, display);
  y -= 11;
  page.drawLine({ start: { x: M, y }, end: { x: M + 28, y }, thickness: 1, color: GOLD_RULE });
  y -= 20;
  if (d.brand.tagline) {
    text(d.brand.tagline, M, 9, regular, MUTED);
    y -= 12;
  }
  text([d.brand.email, d.brand.whatsapp && `WhatsApp ${d.brand.whatsapp}`, d.brand.instagram].filter(Boolean).join("   ·   "), M, 8.5, regular, MUTED);
  y -= 18;
  hairline(y);
  y -= 26;

  // Prepared for (left) and dates (right)
  const top = y;
  label("Prepared for", M);
  y -= 15;
  text(d.lead.businessName, M, 12, semibold);
  y -= 14;
  for (const line of [d.lead.contactPerson, d.lead.email, d.lead.website, d.lead.country].filter(Boolean) as string[]) {
    text(line, M, 9.5, regular, MUTED);
    y -= 12.5;
  }
  const leftBottom = y;
  y = top;
  const dateCol = W - M;
  label("Date", dateCol, "right");
  y -= 15;
  right(d.date, dateCol, 10);
  if (d.validUntil) {
    y -= 22;
    label("Valid until", dateCol, "right");
    y -= 15;
    right(d.validUntil, dateCol, 10);
  }
  y = Math.min(leftBottom, y - 14) - 18;

  // Items: label header over a charcoal hairline, hairline row dividers, right-aligned numbers.
  const cols = { product: M, qty: W - M - 200, unit: W - M - 100, total: W - M };
  const descWidth = cols.qty - cols.product - 40;
  label("Product", cols.product);
  label("Qty", cols.qty, "right");
  label("Unit (USD)", cols.unit, "right");
  label("Total (USD)", cols.total, "right");
  y -= 9;
  hairline(y, INK, 0.75);
  y -= 18;

  for (const item of d.items) {
    const desc = item.description ? wrap(item.description, regular, 8.5, descWidth) : [];
    const name = wrap(item.product, semibold, 10, descWidth);
    ensure(14 * name.length + 11.5 * desc.length + 16);
    name.forEach((l, i) => {
      text(l, cols.product, 10, semibold);
      if (i === 0) {
        right(String(item.qty), cols.qty, 10);
        right(formatUsd(item.unitPriceUsd), cols.unit, 10);
        right(formatUsd(lineTotal(item)), cols.total, 10);
      }
      y -= 14;
    });
    for (const l of desc) {
      text(l, cols.product, 8.5, regular, MUTED);
      y -= 11.5;
    }
    y -= 2;
    hairline(y + 6);
    y -= 14;
  }

  // Total: the one gold figure on the page.
  ensure(50);
  y -= 6;
  const totalText = pdfSafe(`${formatUsd(d.totalUsd)} USD`);
  const totalLeft = cols.total - width(totalText, 18, display);
  y -= 6;
  right(totalText, cols.total, 18, display, GOLD_TEXT);
  label("Total", totalLeft - 16, "right");
  y -= 12;
  page.drawLine({ start: { x: Math.min(cols.unit, totalLeft - 60), y }, end: { x: W - M, y }, thickness: 0.75, color: INK });
  y -= 40;

  if (d.terms) {
    const lines = wrap(d.terms, regular, 9.5, W - 2 * M);
    ensure(24 + lines.length * 14);
    label("Terms", M);
    y -= 16;
    for (const l of lines) {
      ensure(14);
      text(l, M, 9.5);
      y -= 14;
    }
  }

  // Footer on every page: hairline, contact line, page count.
  const pages = pdf.getPages();
  const footer = pdfSafe(`${d.brand.name}   ·   ${d.brand.email}${d.brand.whatsapp ? `   ·   WhatsApp ${d.brand.whatsapp}` : ""}`);
  pages.forEach((p, i) => {
    p.drawLine({ start: { x: M, y: 44 }, end: { x: W - M, y: 44 }, thickness: 0.5, color: RULE });
    p.drawText(footer, { x: M, y: 30, size: 7.5, font: regular, color: MUTED });
    const n = `${i + 1} / ${pages.length}`;
    p.drawText(n, { x: W - M - regular.widthOfTextAtSize(n, 7.5), y: 30, size: 7.5, font: regular, color: MUTED });
  });

  return pdf.save();
}
