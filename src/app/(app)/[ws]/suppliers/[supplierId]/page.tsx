import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getWorkspaceContext } from "@/server/auth/guards";
import { getSupplier } from "@/features/suppliers/queries";
import { formatPkr } from "@/features/sales/money";
import { DeleteProductButton, ProductDialog, SupplierDialog, WhatsAppLink } from "@/features/suppliers/components/supplier-forms";
import { stars } from "@/features/suppliers/format";

export const metadata: Metadata = { title: "Supplier" };

type Props = { params: Promise<{ ws: string; supplierId: string }> };

export default async function SupplierPage({ params }: Props) {
  const { ws, supplierId } = await params;
  await getWorkspaceContext(ws);
  const s = await getSupplier(supplierId);

  return (
    <>
      <Link href={`/${ws}/suppliers`} className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Suppliers
      </Link>
      <PageHeader
        title={s.name}
        description={[s.contactPerson, s.location].filter(Boolean).join(" · ") || undefined}
        actions={<SupplierDialog ws={ws} supplier={s} />}
      />
      <Card className="mb-6">
        <CardContent className="grid gap-2 text-sm sm:grid-cols-3">
          <div>
            <span className="text-muted-foreground">Phone: </span>
            <span className="mr-2 tabular-nums">{s.phone ?? "—"}</span>
            <WhatsAppLink phone={s.phone} />
          </div>
          <div>
            <span className="text-muted-foreground">Quality: </span>
            <span className="text-gold">{stars(s.qualityRating)}</span>
          </div>
          {s.notes && <p className="whitespace-pre-wrap sm:col-span-3">{s.notes}</p>}
        </CardContent>
      </Card>

      <div className="mb-3 flex items-center justify-between">
        <h2 className="type-section-title">Products</h2>
        <ProductDialog ws={ws} supplierId={s.id} product={null} />
      </div>
      <div className="overflow-x-auto rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="text-xs">Product</TableHead>
              <TableHead className="text-xs">Category</TableHead>
              <TableHead className="text-right text-xs">MOQ</TableHead>
              <TableHead className="text-right text-xs">@ 50</TableHead>
              <TableHead className="text-right text-xs">@ 100</TableHead>
              <TableHead className="text-right text-xs">@ 300</TableHead>
              <TableHead className="text-right text-xs">Sample</TableHead>
              <TableHead className="text-right text-xs">Lead time</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {s.products.map((p) => (
              <TableRow key={p.id}>
                <TableCell className="font-medium">{p.name}</TableCell>
                <TableCell className="text-sm">{p.category ?? "—"}</TableCell>
                <TableCell className="text-right tabular-nums">{p.moq ?? "—"}</TableCell>
                <TableCell className="text-right tabular-nums">{formatPkr(p.price50Pkr)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatPkr(p.price100Pkr)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatPkr(p.price300Pkr)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatPkr(p.sampleCostPkr)}</TableCell>
                <TableCell className="text-right tabular-nums">{p.leadTimeDays !== null ? `${p.leadTimeDays} d` : "—"}</TableCell>
                <TableCell className="whitespace-nowrap text-right">
                  <ProductDialog ws={ws} supplierId={s.id} product={p} />
                  <DeleteProductButton ws={ws} supplierId={s.id} product={p} />
                </TableCell>
              </TableRow>
            ))}
            {s.products.length === 0 && (
              <TableRow>
                <TableCell colSpan={9} className="h-24 text-center text-sm text-muted-foreground">
                  No products yet. Click “Add product” with its 50/100/300 pc prices to use it in orders and the margin calculator.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </>
  );
}
