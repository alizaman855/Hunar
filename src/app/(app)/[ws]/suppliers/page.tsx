import type { Metadata } from "next";
import Link from "next/link";
import { Factory } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getWorkspaceContext } from "@/server/auth/guards";
import { getSettings } from "@/server/settings";
import { listProductOptions, listSuppliers } from "@/features/suppliers/queries";
import { MarginCalculator } from "@/features/suppliers/components/margin-calculator";
import { SupplierDialog, WhatsAppLink } from "@/features/suppliers/components/supplier-forms";
import { stars } from "@/features/suppliers/format";
import { EmptyState } from "@/features/sales/components/ledger";

export const metadata: Metadata = { title: "Suppliers" };

type Props = { params: Promise<{ ws: string }> };

export default async function SuppliersPage({ params }: Props) {
  const { ws } = await params;
  await getWorkspaceContext(ws);
  const [suppliers, products, settings] = await Promise.all([listSuppliers(), listProductOptions(), getSettings()]);

  return (
    <>
      <PageHeader title="Suppliers" description="Shared by all workspaces" actions={<SupplierDialog ws={ws} supplier={null} />} />
      <div className="grid gap-6">
        {suppliers.length === 0 ? (
          <EmptyState
            icon={Factory}
            title="No suppliers yet"
            description="Add a supplier, then its products with 50/100/300 pc prices to use them in orders."
            action={<SupplierDialog ws={ws} supplier={null} variant="outline" />}
          />
        ) : (
          <div className="overflow-hidden rounded-lg border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Contact</TableHead>
                  <TableHead>Phone</TableHead>
                  <TableHead>Location</TableHead>
                  <TableHead>Quality</TableHead>
                  <TableHead className="text-right">Products</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {suppliers.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell>
                      <Link href={`/${ws}/suppliers/${s.id}`} className="font-medium hover:text-gold hover:underline">
                        {s.name}
                      </Link>
                    </TableCell>
                    <TableCell>{s.contactPerson ?? "—"}</TableCell>
                    <TableCell>
                      <span className="inline-flex items-center gap-2">
                        <span className="tabular-nums">{s.phone ?? "—"}</span>
                        <WhatsAppLink phone={s.phone} text={`Hi ${s.contactPerson?.split(" ")[0] ?? ""}`.trim()} />
                      </span>
                    </TableCell>
                    <TableCell className="text-muted-foreground">{s.location ?? "—"}</TableCell>
                    <TableCell>{stars(s.qualityRating)}</TableCell>
                    <TableCell className="text-right">{s._count.products}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
        <MarginCalculator products={products} usdToPkr={Number(settings.usdToPkrRate)} />
      </div>
    </>
  );
}
