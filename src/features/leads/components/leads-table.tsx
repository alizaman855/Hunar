"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type RowSelectionState,
  type SortingState,
  type VisibilityState,
} from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ArrowUpDown, AtSign, ChevronLeft, ChevronRight, Columns3, Users } from "lucide-react";
import { formatCompact, formatDate, relativeDue } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { LEAD_SOURCE_LABEL, LEAD_STATUSES, LEAD_TYPE_LABEL } from "@/features/leads/constants";
import { applyFilters, hasActiveFilters, useLeadFilters } from "@/features/leads/filters";
import type { LeadRow, SequenceOption } from "@/features/leads/queries";
import { BulkActionsBar } from "@/features/leads/components/bulk-actions-bar";
import { LeadsToolbar } from "@/features/leads/components/leads-toolbar";
import { FlagBadges, StatusBadge } from "@/features/leads/components/status-badge";
import { cn } from "@/lib/utils";

type Props = {
  ws: string;
  leads: LeadRow[];
  sequences: SequenceOption[];
  aiEnabled: boolean;
  tz: string;
  dueBefore: string;
};

const VISIBILITY_KEY = "hunar:leads:columns";
const DEFAULT_HIDDEN: VisibilityState = { email: false, source: false, followers: false, lastContactAt: false, createdAt: false };
const STATUS_ORDER = Object.fromEntries(LEAD_STATUSES.map((s, i) => [s, i]));

const COLUMN_LABELS: Record<string, string> = {
  status: "Status",
  type: "Type",
  country: "Country",
  instagram: "Instagram",
  email: "Email",
  followers: "Followers",
  productInterest: "Product",
  source: "Source",
  tags: "Tags",
  nextFollowUpAt: "Follow-up",
  lastContactAt: "Last contact",
  createdAt: "Added",
};

function SortHeader({ label, column, align }: { label: string; align?: "right"; column: { getIsSorted: () => false | "asc" | "desc"; toggleSorting: (desc?: boolean) => void } }) {
  const s = column.getIsSorted();
  const Icon = s === "asc" ? ArrowUp : s === "desc" ? ArrowDown : ArrowUpDown;
  return (
    <button
      type="button"
      className={cn(
        "inline-flex items-center gap-1 rounded-sm px-1 uppercase hover:text-foreground",
        align === "right" ? "-mr-1 flex-row-reverse" : "-ml-1",
        s && "text-foreground",
      )}
      onClick={() => column.toggleSorting(s === "asc")}
    >
      {label}
      <Icon className={cn("size-3.5", !s && "opacity-40")} />
    </button>
  );
}

export function LeadsTable({ ws, leads, sequences, aiEnabled, tz, dueBefore }: Props) {
  const [filters, setFilters, resetFilters] = useLeadFilters();
  const [sorting, setSorting] = useState<SortingState>([]);
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>(DEFAULT_HIDDEN);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(VISIBILITY_KEY);
      if (saved) setColumnVisibility(JSON.parse(saved) as VisibilityState);
    } catch {
      /* ignore corrupt preference */
    }
  }, []);
  const updateVisibility = (updater: VisibilityState | ((old: VisibilityState) => VisibilityState)) => {
    setColumnVisibility((old) => {
      const next = typeof updater === "function" ? updater(old) : updater;
      localStorage.setItem(VISIBILITY_KEY, JSON.stringify(next));
      return next;
    });
  };

  const dueBeforeMs = new Date(dueBefore).getTime();
  const filtered = useMemo(() => applyFilters(leads, filters, dueBeforeMs), [leads, filters, dueBeforeMs]);
  const dueCount = useMemo(
    () => leads.filter((l) => l.nextFollowUpAt && new Date(l.nextFollowUpAt).getTime() <= dueBeforeMs).length,
    [leads, dueBeforeMs],
  );

  const columns = useMemo<ColumnDef<LeadRow>[]>(
    () => [
      {
        id: "select",
        header: ({ table }) => (
          <Checkbox
            checked={table.getIsAllRowsSelected() || (table.getIsSomeRowsSelected() && "indeterminate")}
            onCheckedChange={(v) => table.toggleAllRowsSelected(Boolean(v))}
            aria-label="Select all"
          />
        ),
        cell: ({ row }) => (
          <Checkbox checked={row.getIsSelected()} onCheckedChange={(v) => row.toggleSelected(Boolean(v))} aria-label={`Select ${row.original.businessName}`} />
        ),
        enableSorting: false,
        enableHiding: false,
      },
      {
        accessorKey: "businessName",
        header: ({ column }) => <SortHeader label="Business" column={column} />,
        cell: ({ row }) => {
          const l = row.original;
          return (
            <div className="flex min-w-44 flex-col">
              <Link href={`/${ws}/leads/${l.id}`} className="rounded-sm font-medium hover:text-gold hover:underline">
                {l.businessName}
              </Link>
              <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                {l.contactPerson}
                <FlagBadges doNotContact={l.doNotContact} emailBounced={l.emailBounced} />
              </span>
            </div>
          );
        },
        enableHiding: false,
      },
      {
        accessorKey: "status",
        header: ({ column }) => <SortHeader label="Status" column={column} />,
        sortingFn: (a, b) => STATUS_ORDER[a.original.status]! - STATUS_ORDER[b.original.status]!,
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
      },
      {
        accessorKey: "type",
        header: ({ column }) => <SortHeader label="Type" column={column} />,
        cell: ({ row }) => <span className="whitespace-nowrap">{LEAD_TYPE_LABEL[row.original.type]}</span>,
      },
      {
        accessorKey: "country",
        header: ({ column }) => <SortHeader label="Country" column={column} />,
        cell: ({ row }) =>
          row.original.country ? (
            <span className="whitespace-nowrap text-muted-foreground">{row.original.country}</span>
          ) : (
            <span className="text-muted-foreground">—</span>
          ),
      },
      {
        accessorKey: "instagram",
        header: "Instagram",
        enableSorting: false,
        cell: ({ row }) =>
          row.original.instagram ? (
            <a
              href={`https://instagram.com/${row.original.instagram}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-sm hover:text-gold hover:underline"
            >
              <AtSign className="size-3.5 text-muted-foreground" />
              {row.original.instagram}
            </a>
          ) : (
            <span className="text-muted-foreground">—</span>
          ),
      },
      {
        accessorKey: "email",
        header: "Email",
        enableSorting: false,
        cell: ({ row }) => <span className={cn(!row.original.email && "text-muted-foreground")}>{row.original.email ?? "—"}</span>,
      },
      {
        accessorKey: "followers",
        header: ({ column }) => <SortHeader label="Followers" align="right" column={column} />,
        sortUndefined: "last",
        cell: ({ row }) => <span className="tabular-nums">{formatCompact(row.original.followers)}</span>,
      },
      {
        accessorKey: "productInterest",
        header: ({ column }) => <SortHeader label="Product" column={column} />,
        cell: ({ row }) => <span className="whitespace-nowrap">{row.original.productInterest ?? "—"}</span>,
      },
      {
        accessorKey: "source",
        header: ({ column }) => <SortHeader label="Source" column={column} />,
        cell: ({ row }) => LEAD_SOURCE_LABEL[row.original.source],
      },
      {
        accessorKey: "tags",
        header: "Tags",
        enableSorting: false,
        cell: ({ row }) => (
          <div className="flex max-w-48 flex-wrap gap-1">
            {row.original.tags.map((t) => (
              <Badge key={t} variant="secondary" className="font-normal">
                {t}
              </Badge>
            ))}
          </div>
        ),
      },
      {
        accessorKey: "nextFollowUpAt",
        header: ({ column }) => <SortHeader label="Follow-up" column={column} />,
        sortingFn: "datetime",
        sortUndefined: "last",
        cell: ({ row }) => {
          const due = relativeDue(row.original.nextFollowUpAt, tz);
          if (!due) return <span className="text-muted-foreground">—</span>;
          return (
            <span
              className={cn(
                "whitespace-nowrap",
                due.overdue && "font-medium text-destructive",
                due.today && "font-medium text-gold",
              )}
              title={formatDate(row.original.nextFollowUpAt, tz)}
            >
              {due.label}
            </span>
          );
        },
      },
      {
        accessorKey: "lastContactAt",
        header: ({ column }) => <SortHeader label="Last contact" column={column} />,
        sortingFn: "datetime",
        sortUndefined: "last",
        cell: ({ row }) => <span className="whitespace-nowrap text-muted-foreground">{formatDate(row.original.lastContactAt, tz)}</span>,
      },
      {
        accessorKey: "createdAt",
        header: ({ column }) => <SortHeader label="Added" column={column} />,
        sortingFn: "datetime",
        cell: ({ row }) => <span className="whitespace-nowrap text-muted-foreground">{formatDate(row.original.createdAt, tz)}</span>,
      },
    ],
    [ws, tz],
  );

  const table = useReactTable({
    data: filtered,
    columns,
    state: { sorting, rowSelection, columnVisibility },
    getRowId: (row) => row.id,
    onSortingChange: setSorting,
    onRowSelectionChange: setRowSelection,
    onColumnVisibilityChange: updateVisibility,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageSize: 50 } },
    autoResetPageIndex: true,
  });

  // Bulk actions only touch selected rows that are visible under the current filters.
  const selectedIds = filtered.filter((l) => rowSelection[l.id]).map((l) => l.id);
  const { pageIndex, pageSize } = table.getState().pagination;

  return (
    <div className="flex flex-col gap-3">
      <LeadsToolbar leads={leads} filters={filters} onChange={setFilters} onReset={resetFilters} dueCount={dueCount}>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="sm">
              <Columns3 className="size-4" /> Columns
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuLabel>Show columns</DropdownMenuLabel>
            <DropdownMenuSeparator />
            {table
              .getAllLeafColumns()
              .filter((c) => c.getCanHide())
              .map((c) => (
                <DropdownMenuCheckboxItem
                  key={c.id}
                  checked={c.getIsVisible()}
                  onCheckedChange={(v) => c.toggleVisibility(Boolean(v))}
                  onSelect={(e) => e.preventDefault()}
                >
                  {COLUMN_LABELS[c.id] ?? c.id}
                </DropdownMenuCheckboxItem>
              ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </LeadsToolbar>

      <div className="overflow-hidden rounded-lg border bg-card">
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((hg) => (
              <TableRow key={hg.id}>
                {hg.headers.map((h) => (
                  <TableHead key={h.id} className={cn(h.column.id === "select" && "w-10", h.column.id === "followers" && "text-right")}>
                    {h.isPlaceholder ? null : flexRender(h.column.columnDef.header, h.getContext())}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {table.getRowModel().rows.length ? (
              table.getRowModel().rows.map((row) => (
                <TableRow key={row.id} data-state={row.getIsSelected() ? "selected" : undefined}>
                  {row.getVisibleCells().map((cell) => (
                    <TableCell key={cell.id} className={cn("py-1.5", cell.column.id === "followers" && "text-right")}>
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={columns.length} className="h-auto py-10 whitespace-normal">
                  <div className="flex flex-col items-center gap-3 text-center">
                    <span className="inline-flex size-10 items-center justify-center rounded-full border border-border">
                      <Users className="size-[18px] text-muted-foreground" aria-hidden />
                    </span>
                    <div>
                      <h3 className="type-section-title">{leads.length === 0 ? "No leads yet" : "No matching leads"}</h3>
                      <p className="mt-1 max-w-[320px] text-sm text-muted-foreground">
                        {leads.length === 0
                          ? "Add one or import your tracker."
                          : hasActiveFilters(filters)
                            ? "No leads match these filters."
                            : "No leads in this view. Clear the filters or add a lead."}
                      </p>
                    </div>
                    {leads.length === 0 ? (
                      <Button asChild variant="outline" size="sm">
                        <Link href={`/${ws}/leads/import`}>Import leads</Link>
                      </Button>
                    ) : (
                      hasActiveFilters(filters) && (
                        <Button variant="outline" size="sm" onClick={resetFilters}>
                          Clear filters
                        </Button>
                      )
                    )}
                  </div>
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-muted-foreground">
        <span className="tabular-nums">
          {filtered.length === leads.length ? `${leads.length} leads` : `${filtered.length} of ${leads.length} leads`}
        </span>
        {table.getPageCount() > 1 && (
          <div className="flex items-center gap-2">
            <span className="tabular-nums">
              {pageIndex * pageSize + 1}–{Math.min((pageIndex + 1) * pageSize, filtered.length)}
            </span>
            <Button variant="outline" size="icon-sm" onClick={() => table.previousPage()} disabled={!table.getCanPreviousPage()} aria-label="Previous page">
              <ChevronLeft className="size-4" />
            </Button>
            <Button variant="outline" size="icon-sm" onClick={() => table.nextPage()} disabled={!table.getCanNextPage()} aria-label="Next page">
              <ChevronRight className="size-4" />
            </Button>
          </div>
        )}
      </div>

      {selectedIds.length > 0 && (
        <BulkActionsBar ws={ws} ids={selectedIds} sequences={sequences} aiEnabled={aiEnabled} onDone={() => setRowSelection({})} />
      )}
    </div>
  );
}
