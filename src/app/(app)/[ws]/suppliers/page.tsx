import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getWorkspaceContext } from "@/server/auth/guards";
import { getSettings } from "@/server/settings";
import { listProductOptions, listSuppliers } from "@/features/suppliers/queries";
import { MarginCalculator } from "@/features/suppliers/components/margin-calculator";
import { SupplierDialog, WhatsAppLink } from "@/features/suppliers/components/supplier-forms";
import { stars } from "@/features/suppliers/format";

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
        <div className="overflow-x-auto rounded-lg border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-xs">Name</TableHead>
                <TableHead className="text-xs">Contact</TableHead>
                <TableHead className="text-xs">Phone</TableHead>
                <TableHead className="text-xs">Location</TableHead>
                <TableHead className="text-xs">Quality</TableHead>
                <TableHead className="text-xs">Products</TableHead>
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
                  <TableCell className="text-sm">{s.contactPerson ?? "—"}</TableCell>
                  <TableCell className="text-sm whitespace-nowrap">
                    <span className="mr-2 tabular-nums">{s.phone ?? "—"}</span>
                    <WhatsAppLink phone={s.phone} text={`Hi ${s.contactPerson?.split(" ")[0] ?? ""}`.trim()} />
                  </TableCell>
                  <TableCell className="text-sm">{s.location ?? "—"}</TableCell>
                  <TableCell className="text-sm whitespace-nowrap text-gold">{stars(s.qualityRating)}</TableCell>
                  <TableCell className="text-sm tabular-nums">{s._count.products}</TableCell>
                </TableRow>
              ))}
              {suppliers.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="h-24 text-center text-sm text-muted-foreground">
                    No suppliers yet. Click “New supplier”, then add its products and prices.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
        <MarginCalculator products={products} usdToPkr={Number(settings.usdToPkrRate)} />
      </div>
    </>
  );
}
