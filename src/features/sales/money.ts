/**
 * Money math for quotes, orders and the margin calculator. Pure and client-safe.
 * Amounts are plain numbers rounded to cents; the DB stores Decimals.
 */

export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export type QuoteItem = { product: string; description?: string | null; qty: number; unitPriceUsd: number };
export type OrderItem = { product: string; qty: number; unitPriceUsd: number; supplierProductId?: string | null; supplierCostPkr: number };

export const lineTotal = (i: { qty: number; unitPriceUsd: number }) => round2(i.qty * i.unitPriceUsd);
export const itemsTotal = (items: { qty: number; unitPriceUsd: number }[]) => round2(items.reduce((s, i) => s + lineTotal(i), 0));

export type PriceTiers = { price50Pkr: number | null; price100Pkr: number | null; price300Pkr: number | null };

/** Supplier price per piece for a quantity: the 300 tier from 300 pcs, 100 from 100, else 50. Falls back to the nearest tier set. */
export function tierPricePkr(p: PriceTiers, qty: number): number | null {
  const order: (keyof PriceTiers)[] = qty >= 300 ? ["price300Pkr", "price100Pkr", "price50Pkr"] : qty >= 100 ? ["price100Pkr", "price50Pkr", "price300Pkr"] : ["price50Pkr", "price100Pkr", "price300Pkr"];
  for (const k of order) if (p[k] !== null && p[k] !== undefined) return p[k];
  return null;
}

export type Margin = { costUsdPerPc: number; profitPerPc: number; totalProfit: number; revenue: number; marginPct: number | null };

/** Selling price (USD/pc) vs supplier cost (PKR/pc) at the given rate. */
export function margin(sellUsdPerPc: number, costPkrPerPc: number, qty: number, usdToPkr: number): Margin {
  const costUsdPerPc = usdToPkr > 0 ? costPkrPerPc / usdToPkr : 0;
  const profitPerPc = sellUsdPerPc - costUsdPerPc;
  return {
    costUsdPerPc: round2(costUsdPerPc),
    profitPerPc: round2(profitPerPc),
    totalProfit: round2(profitPerPc * qty),
    revenue: round2(sellUsdPerPc * qty),
    marginPct: sellUsdPerPc > 0 ? Math.round((profitPerPc / sellUsdPerPc) * 1000) / 10 : null,
  };
}

/** Revenue, supplier cost and profit of an order, at the rate frozen on the order. */
export function orderProfit(items: OrderItem[], usdToPkr: number) {
  const revenue = itemsTotal(items);
  const costPkr = items.reduce((s, i) => s + i.qty * i.supplierCostPkr, 0);
  const costUsd = usdToPkr > 0 ? round2(costPkr / usdToPkr) : 0;
  const profit = round2(revenue - costUsd);
  return { revenue, costPkr: round2(costPkr), costUsd, profit, marginPct: revenue > 0 ? Math.round((profit / revenue) * 1000) / 10 : null };
}

export const outstanding = (o: { totalUsd: number; advancePaidUsd: number; balancePaidUsd: number }) =>
  round2(o.totalUsd - o.advancePaidUsd - o.balancePaidUsd);

export const DEFAULT_QUOTE_TERMS = "MOQ: 50 pcs per design\nLead time: 25–30 days after advance payment\nPayment: 50% advance, 50% before shipping";

export const formatPkr = (n: number | null | undefined) =>
  n === null || n === undefined ? "—" : `Rs ${new Intl.NumberFormat("en-PK", { maximumFractionDigits: 0 }).format(n)}`;
