import "server-only";
import { notFound } from "next/navigation";
import type { SupplierProduct } from "@prisma/client";
import { db } from "@/server/db";
import { numOrNull } from "@/features/sales/server";

const productRow = (p: SupplierProduct) => ({
  id: p.id,
  supplierId: p.supplierId,
  name: p.name,
  category: p.category,
  moq: p.moq,
  price50Pkr: numOrNull(p.price50Pkr),
  price100Pkr: numOrNull(p.price100Pkr),
  price300Pkr: numOrNull(p.price300Pkr),
  sampleCostPkr: numOrNull(p.sampleCostPkr),
  leadTimeDays: p.leadTimeDays,
});
export type ProductRow = ReturnType<typeof productRow>;

export async function listSuppliers() {
  return db.supplier.findMany({
    orderBy: { name: "asc" },
    include: { _count: { select: { products: true, orders: true, samples: true } } },
  });
}
export type SupplierRow = Awaited<ReturnType<typeof listSuppliers>>[number];

export async function getSupplier(id: string) {
  const s = await db.supplier.findUnique({ where: { id }, include: { products: { orderBy: { name: "asc" } } } });
  if (!s) notFound();
  return { ...s, products: s.products.map(productRow) };
}

/** Every supplier product, for pickers (margin calculator, order lines). */
export async function listProductOptions() {
  const rows = await db.supplierProduct.findMany({ include: { supplier: { select: { id: true, name: true } } }, orderBy: [{ supplier: { name: "asc" } }, { name: "asc" }] });
  return rows.map((p) => ({ ...productRow(p), supplierName: p.supplier.name }));
}
export type ProductOption = Awaited<ReturnType<typeof listProductOptions>>[number];

export async function listSupplierOptions() {
  return db.supplier.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } });
}
