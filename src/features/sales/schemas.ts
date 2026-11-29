import { z } from "zod";
import type { OrderStatus, QuoteStatus } from "@prisma/client";

/** Client-safe Zod schemas and labels for quotes, samples, orders and suppliers. */

const money = z.number().finite().min(0).max(10_000_000);
const qty = z.number().int().min(1).max(10_000_000);
const optText = (max: number) => z.string().trim().max(max).optional().transform((v) => (v ? v : null));
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");
const optDate = z.union([date, z.literal("")]).optional().transform((v) => (v ? v : null));

export const QUOTE_STATUSES = ["DRAFT", "SENT", "ACCEPTED", "REJECTED"] as const satisfies readonly QuoteStatus[];
export const QUOTE_STATUS_LABEL: Record<QuoteStatus, string> = { DRAFT: "Draft", SENT: "Sent", ACCEPTED: "Accepted", REJECTED: "Rejected" };

export const ORDER_STATUSES = ["CONFIRMED", "IN_PRODUCTION", "QC", "SHIPPED", "DELIVERED", "CANCELLED"] as const satisfies readonly OrderStatus[];
export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  CONFIRMED: "Confirmed",
  IN_PRODUCTION: "In production",
  QC: "QC",
  SHIPPED: "Shipped",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
};

export const quoteItemSchema = z.object({
  product: z.string().trim().min(1, "Product is required").max(200),
  description: optText(500),
  qty,
  unitPriceUsd: money,
});
export const quoteSchema = z.object({
  items: z.array(quoteItemSchema).min(1, "Add at least one item").max(50),
  terms: optText(3_000),
  validUntil: optDate,
});
export type QuoteInput = z.input<typeof quoteSchema>;

export const orderItemSchema = z.object({
  product: z.string().trim().min(1, "Product is required").max(200),
  qty,
  unitPriceUsd: money,
  supplierProductId: z.string().min(1).nullable().optional().transform((v) => v ?? null),
  supplierCostPkr: money,
});
export const orderCreateSchema = z.object({
  quoteId: z.string().min(1).nullable().optional(),
  supplierId: z.string().min(1).nullable().optional(),
  items: z.array(orderItemSchema).min(1, "Add at least one item").max(50),
  dueDate: optDate,
  notes: optText(5_000),
});
export type OrderCreateInput = z.input<typeof orderCreateSchema>;

export const orderUpdateSchema = z.object({
  status: z.enum(ORDER_STATUSES),
  courier: optText(100),
  trackingNumber: optText(100),
  dueDate: optDate,
  advancePaidUsd: money,
  advancePaidAt: optDate,
  balancePaidUsd: money,
  balancePaidAt: optDate,
  notes: optText(5_000),
});
export type OrderUpdateInput = z.input<typeof orderUpdateSchema>;

export const sampleSchema = z.object({
  product: z.string().trim().min(1, "Product is required").max(200),
  supplierId: z.string().min(1).nullable().optional().transform((v) => v ?? null),
  costPkr: money.nullable().optional().transform((v) => v ?? null),
  courier: optText(100),
  trackingNumber: optText(100),
  sentAt: date,
});
export type SampleInput = z.input<typeof sampleSchema>;

export const supplierSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(200),
  contactPerson: optText(120),
  phone: optText(40),
  location: optText(200),
  qualityRating: z.number().int().min(1).max(5).nullable().optional().transform((v) => v ?? null),
  notes: optText(5_000),
});
export type SupplierInput = z.input<typeof supplierSchema>;

const optMoney = money.nullable().optional().transform((v) => v ?? null);
export const supplierProductSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(200),
  category: optText(100),
  moq: z.number().int().min(1).max(10_000_000).nullable().optional().transform((v) => v ?? null),
  price50Pkr: optMoney,
  price100Pkr: optMoney,
  price300Pkr: optMoney,
  sampleCostPkr: optMoney,
  leadTimeDays: z.number().int().min(0).max(365).nullable().optional().transform((v) => v ?? null),
});
export type SupplierProductInput = z.input<typeof supplierProductSchema>;
