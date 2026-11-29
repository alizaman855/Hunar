"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { fail, ok, type ActionResult } from "@/lib/action";
import { db } from "@/server/db";
import { getWorkspaceContext } from "@/server/auth/guards";
import { normalizePhone } from "@/features/leads/normalize";
import { supplierProductSchema, supplierSchema, type SupplierInput, type SupplierProductInput } from "@/features/sales/schemas";

/** Suppliers are shared across workspaces; any workspace (or "all") may edit them. */
const revalidate = (ws: string, id?: string) => {
  revalidatePath(`/${ws}/suppliers`);
  if (id) revalidatePath(`/${ws}/suppliers/${id}`);
};

function supplierData(input: SupplierInput) {
  const parsed = supplierSchema.safeParse(input);
  if (!parsed.success) return { error: fail("Check the highlighted fields.", z.flattenError(parsed.error).fieldErrors) };
  const data = parsed.data;
  if (data.phone) {
    const phone = normalizePhone(data.phone, "PK");
    if (!phone.valid) return { error: fail("Invalid phone number.", { phone: ["Use a full number, e.g. +92 300 1234567"] }) };
    data.phone = phone.value;
  }
  return { data };
}

export async function saveSupplier(ws: string, id: string | null, input: SupplierInput): Promise<ActionResult<{ id: string }>> {
  await getWorkspaceContext(ws);
  const res = supplierData(input);
  if ("error" in res) return res.error!;
  if (id) {
    const { count } = await db.supplier.updateMany({ where: { id }, data: res.data });
    if (!count) return fail("Supplier not found.");
    revalidate(ws, id);
    return ok({ id });
  }
  const s = await db.supplier.create({ data: res.data });
  revalidate(ws);
  return ok({ id: s.id });
}

export async function saveSupplierProduct(ws: string, supplierId: string, id: string | null, input: SupplierProductInput): Promise<ActionResult> {
  await getWorkspaceContext(ws);
  const parsed = supplierProductSchema.safeParse(input);
  if (!parsed.success) return fail("Check the highlighted fields.", z.flattenError(parsed.error).fieldErrors);
  try {
    if (id) {
      const { count } = await db.supplierProduct.updateMany({ where: { id, supplierId }, data: parsed.data });
      if (!count) return fail("Product not found.");
    } else {
      const supplier = await db.supplier.findUnique({ where: { id: supplierId }, select: { id: true } });
      if (!supplier) return fail("Supplier not found.");
      await db.supplierProduct.create({ data: { ...parsed.data, supplierId } });
    }
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return fail("This supplier already has a product with that name.", { name: ["Name already used"] });
    }
    throw e;
  }
  revalidate(ws, supplierId);
  return ok(undefined);
}

export async function deleteSupplierProduct(ws: string, supplierId: string, id: string): Promise<ActionResult> {
  await getWorkspaceContext(ws);
  // Orders keep their own copy of product name and cost, so history is unaffected.
  const { count } = await db.supplierProduct.deleteMany({ where: { id, supplierId } });
  if (!count) return fail("Product not found.");
  revalidate(ws, supplierId);
  return ok(undefined);
}
