import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Boxes } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getWorkspaceContext } from "@/server/auth/guards";
import { getSupplier } from "@/features/suppliers/queries";
import { formatPkr } from "@/features/sales/money";
import { DeleteProductButton, ProductDialog, SupplierDialog, WhatsAppLink } from "@/features/suppliers/components/supplier-forms";
import { stars } from "@/features/suppliers/format";
import { EmptyState } from "@/components/ui/empty-state";
import { Fact } from "@/features/sales/components/ledger";

export const metadata: Metadata = { title: "Supplier" };

type Props = { params: Promise<{ ws: string; supplierId: string }> };

export default async function SupplierPage({ params }: Props) {
  const { ws, supplierId } = await params;
  await getWorkspaceContext(ws);
  const s = await getSupplier(supplierId);

  return (
    <>
      <Link href={`/${ws}/suppliers`} className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft aria-hidden className="size-4" /> Suppliers
      </Link>
      <PageHeader
        title={s.name}
        description="Supplier · shared by all workspaces"
        actions={<SupplierDialog ws={ws} supplier={s} />}
      />
      <div className="mb-6 rounded-lg border bg-card p-4">
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
          <Fact label="Contact">{s.contactPerson ?? "—"}</Fact>
          <Fact label="Location">{s.location ?? "—"}</Fact>
          <Fact label="Phone" className="col-span-2 sm:col-span-1">
            <span className="inline-flex flex-wrap items-center gap-2">
              <span>{s.phone ?? "—"}</span>
              <WhatsAppLink phone={s.phone} />
            </span>
          </Fact>
          <Fact label="Quality">{stars(s.qualityRating)}</Fact>
        </dl>
        {s.notes && (
          <div className="mt-4 border-t border-border pt-4">
            <p className="type-label">Notes</p>
            <p className="mt-1 text-sm whitespace-pre-wrap">{s.notes}</p>
          </div>
        )}
      </div>

      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 className="type-section-title">Products</h2>
        {s.products.length > 0 && <ProductDialog ws={ws} supplierId={s.id} product={null} />}
      </div>
      {s.products.length === 0 ? (
        <EmptyState
          icon={Boxes}
          title="No products yet"
          description="Add a product with its 50/100/300 pc prices to use it in orders and the margin calculator."
          action={<ProductDialog ws={ws} supplierId={s.id} product={null} variant="outline" />}
        />
      ) : (
        <div className="overflow-hidden rounded-lg border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Product</TableHead>
                <TableHead>Category</TableHead>
                <TableHead className="text-right">MOQ</TableHead>
                <TableHead className="text-right">@ 50</TableHead>
                <TableHead className="text-right">@ 100</TableHead>
                <TableHead className="text-right">@ 300</TableHead>
                <TableHead className="text-right">Sample</TableHead>
                <TableHead className="text-right">Lead time</TableHead>
                <TableHead>
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {s.products.map((p) => (
                <TableRow key={p.id}>
                  <TableCell className="font-medium">{p.name}</TableCell>
                  <TableCell className="text-muted-foreground">{p.category ?? "—"}</TableCell>
                  <TableCell className="text-right">{p.moq ?? "—"}</TableCell>
                  <TableCell className="text-right">{formatPkr(p.price50Pkr)}</TableCell>
                  <TableCell className="text-right">{formatPkr(p.price100Pkr)}</TableCell>
                  <TableCell className="text-right">{formatPkr(p.price300Pkr)}</TableCell>
                  <TableCell className="text-right">{formatPkr(p.sampleCostPkr)}</TableCell>
                  <TableCell className="text-right">{p.leadTimeDays !== null ? `${p.leadTimeDays} d` : "—"}</TableCell>
                  <TableCell className="text-right">
                    <span className="inline-flex items-center gap-1">
                      <ProductDialog ws={ws} supplierId={s.id} product={p} />
                      <DeleteProductButton ws={ws} supplierId={s.id} product={p} />
                    </span>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </>
  );
}
