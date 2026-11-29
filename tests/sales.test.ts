import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { itemsTotal, margin, orderProfit, outstanding, tierPricePkr } from "@/features/sales/money";
import { buildQuotePdf, pdfSafe } from "@/features/quotes/pdf";

describe("money", () => {
  it("picks the supplier price tier by quantity, falling back to the nearest set tier", () => {
    const p = { price50Pkr: 1500, price100Pkr: 1400, price300Pkr: 1250 };
    expect(tierPricePkr(p, 10)).toBe(1500);
    expect(tierPricePkr(p, 100)).toBe(1400);
    expect(tierPricePkr(p, 299)).toBe(1400);
    expect(tierPricePkr(p, 300)).toBe(1250);
    expect(tierPricePkr({ price50Pkr: null, price100Pkr: 1400, price300Pkr: null }, 500)).toBe(1400);
    expect(tierPricePkr({ price50Pkr: null, price100Pkr: null, price300Pkr: null }, 50)).toBeNull();
  });

  it("margin: cost in USD at the rate, profit per piece, total and %", () => {
    expect(margin(10, 1400, 100, 280)).toEqual({ costUsdPerPc: 5, profitPerPc: 5, totalProfit: 500, revenue: 1000, marginPct: 50 });
    expect(margin(4, 1400, 10, 280).profitPerPc).toBe(-1);
    expect(margin(0, 1400, 10, 280).marginPct).toBeNull();
  });

  it("order totals, profit at the frozen rate, and outstanding", () => {
    const items = [
      { product: "Gloves", qty: 100, unitPriceUsd: 12.5, supplierCostPkr: 1400 },
      { product: "Wraps", qty: 50, unitPriceUsd: 2.1, supplierCostPkr: 280 },
    ];
    expect(itemsTotal(items)).toBe(1355);
    expect(orderProfit(items, 280)).toEqual({ revenue: 1355, costPkr: 154000, costUsd: 550, profit: 805, marginPct: 59.4 });
    expect(outstanding({ totalUsd: 1355, advancePaidUsd: 677.5, balancePaidUsd: 0 })).toBe(677.5);
  });
});

describe("quote PDF", () => {
  it("replaces characters the standard fonts can't draw", () => {
    expect(pdfSafe("“Hi” – 25–30 days → ok… ✓")).toBe('"Hi" - 25-30 days ? ok... ?');
  });

  it("builds a valid PDF, even with long text spilling onto a second page", async () => {
    const bytes = await buildQuotePdf({
      number: "Q-2026-0001",
      date: "30 Nov 2026",
      validUntil: "30 Dec 2026",
      items: Array.from({ length: 40 }, (_, i) => ({ product: `Boxing gloves 16oz #${i}`, description: "PU leather, custom logo, Velcro strap", qty: 100, unitPriceUsd: 12.5 })),
      totalUsd: 50_000,
      terms: "MOQ: 50 pcs\nLead time: 25–30 days\nPayment: 50% advance, 50% before shipping",
      brand: { name: "TheHunar", tagline: "Leather & fight gear · Sialkot, Pakistan", email: "thehunar.official@gmail.com", whatsapp: "+92 300 1234567", instagram: "instagram.com/thehunar.pk" },
      lead: { businessName: "Iron Fist Boxing", contactPerson: "Sam", email: "sam@ironfist.co.uk", country: "United Kingdom", website: "ironfist.co.uk" },
    });
    expect(Buffer.from(bytes.slice(0, 5)).toString()).toBe("%PDF-");
    expect((await PDFDocument.load(bytes)).getPageCount()).toBeGreaterThan(1);
  });
});
