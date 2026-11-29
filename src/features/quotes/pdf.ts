import "server-only";
import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from "pdf-lib";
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

const GOLD = rgb(0.72, 0.59, 0.35);
const INK = rgb(0.13, 0.13, 0.13);
const MUTED = rgb(0.45, 0.45, 0.45);
const LINE = rgb(0.86, 0.86, 0.86);

/** The standard PDF fonts only cover WinAnsi; replace anything else so drawing never throws. */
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
  pdf.setTitle(`Quote ${d.number}`);
  pdf.setAuthor(d.brand.name);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);

  const W = 595.28;
  const H = 841.89;
  const M = 50;
  let page: PDFPage = pdf.addPage([W, H]);
  let y = H - M;

  const text = (s: string, x: number, size = 10, font = regular, color = INK) => page.drawText(pdfSafe(s), { x, y, size, font, color });
  const right = (s: string, xRight: number, size = 10, font = regular, color = INK) =>
    page.drawText(pdfSafe(s), { x: xRight - font.widthOfTextAtSize(pdfSafe(s), size), y, size, font, color });
  const ensure = (needed: number) => {
    if (y - needed < M + 30) {
      page = pdf.addPage([W, H]);
      y = H - M;
    }
  };

  // Header: brand left, quote meta right.
  text(d.brand.name, M, 22, bold, GOLD);
  right("QUOTATION", W - M, 14, bold);
  y -= 16;
  if (d.brand.tagline) text(d.brand.tagline, M, 9, regular, MUTED);
  right(d.number, W - M, 10, bold);
  y -= 13;
  text([d.brand.email, d.brand.whatsapp && `WhatsApp ${d.brand.whatsapp}`].filter(Boolean).join("  ·  "), M, 9, regular, MUTED);
  right(`Date: ${d.date}`, W - M, 9, regular, MUTED);
  y -= 12;
  text(d.brand.instagram, M, 9, regular, MUTED);
  if (d.validUntil) right(`Valid until: ${d.validUntil}`, W - M, 9, regular, MUTED);
  y -= 16;
  page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 1, color: GOLD });
  y -= 24;

  // Customer
  text("PREPARED FOR", M, 8, bold, MUTED);
  y -= 14;
  text(d.lead.businessName, M, 12, bold);
  y -= 14;
  for (const line of [d.lead.contactPerson, d.lead.email, d.lead.website, d.lead.country].filter(Boolean) as string[]) {
    text(line, M, 10, regular, MUTED);
    y -= 13;
  }
  y -= 14;

  // Items table
  const cols = { product: M, qty: W - M - 190, unit: W - M - 95, total: W - M };
  const descWidth = cols.qty - cols.product - 20;
  page.drawRectangle({ x: M, y: y - 6, width: W - 2 * M, height: 20, color: rgb(0.96, 0.94, 0.9) });
  y += 1;
  text("Product", cols.product + 6, 9, bold);
  right("Qty", cols.qty, 9, bold);
  right("Unit (USD)", cols.unit, 9, bold);
  right("Total (USD)", cols.total - 6, 9, bold);
  y -= 24;

  for (const item of d.items) {
    const desc = item.description ? wrap(item.description, regular, 9, descWidth) : [];
    const name = wrap(item.product, bold, 10, descWidth);
    ensure(14 * name.length + 12 * desc.length + 10);
    name.forEach((l, i) => {
      text(l, cols.product + 6, 10, bold);
      if (i === 0) {
        right(String(item.qty), cols.qty, 10);
        right(formatUsd(item.unitPriceUsd), cols.unit, 10);
        right(formatUsd(lineTotal(item)), cols.total - 6, 10);
      }
      y -= 14;
    });
    for (const l of desc) {
      text(l, cols.product + 6, 9, regular, MUTED);
      y -= 12;
    }
    y -= 4;
    page.drawLine({ start: { x: M, y: y + 6 }, end: { x: W - M, y: y + 6 }, thickness: 0.5, color: LINE });
    y -= 6;
  }

  ensure(40);
  y -= 6;
  right("Total", cols.unit, 11, bold);
  right(`${formatUsd(d.totalUsd)} USD`, cols.total - 6, 12, bold, GOLD);
  y -= 34;

  if (d.terms) {
    const lines = wrap(d.terms, regular, 10, W - 2 * M);
    ensure(20 + lines.length * 14);
    text("TERMS", M, 8, bold, MUTED);
    y -= 15;
    for (const l of lines) {
      ensure(14);
      text(l, M, 10);
      y -= 14;
    }
  }

  // Footer on every page
  for (const p of pdf.getPages()) {
    const footer = pdfSafe(`${d.brand.name}  ·  ${d.brand.email}${d.brand.whatsapp ? `  ·  WhatsApp ${d.brand.whatsapp}` : ""}`);
    p.drawText(footer, { x: (W - regular.widthOfTextAtSize(footer, 8)) / 2, y: 28, size: 8, font: regular, color: MUTED });
  }

  return pdf.save();
}
