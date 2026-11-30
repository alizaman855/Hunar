"use client";

import { useMemo, useOptimistic, useRef, useState, useTransition } from "react";
import Link from "next/link";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import { ArrowRightLeft, BellRing, Package } from "lucide-react";
import { toast } from "sonner";
import type { LeadStatus } from "@prisma/client";
import { relativeDue } from "@/lib/format";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { changeLeadStatus } from "@/features/leads/actions";
import { LEAD_STATUS_DOT, LEAD_STATUS_LABEL, LEAD_STATUSES, LEAD_TYPE_LABEL } from "@/features/leads/constants";
import { applyFilters, useLeadFilters } from "@/features/leads/filters";
import type { LeadRow } from "@/features/leads/queries";
import { LeadsToolbar } from "@/features/leads/components/leads-toolbar";
import { LostReasonDialog } from "@/features/leads/components/lost-reason-dialog";
import { FlagBadges, StatusBadge } from "@/features/leads/components/status-badge";
import { cn } from "@/lib/utils";

type Props = { ws: string; leads: LeadRow[]; tz: string; dueBefore: string };
type Move = { id: string; status: LeadStatus };

export function KanbanBoard({ ws, leads, tz, dueBefore }: Props) {
  const [filters, setFilters, resetFilters] = useLeadFilters();
  const [optimisticLeads, applyMove] = useOptimistic(leads, (state: LeadRow[], move: Move) =>
    state.map((l) => (l.id === move.id ? { ...l, status: move.status } : l)),
  );
  const [, startTransition] = useTransition();
  const [activeId, setActiveId] = useState<string | null>(null);
  const [pendingLost, setPendingLost] = useState<LeadRow | null>(null);
  const columnRefs = useRef<Partial<Record<LeadStatus, HTMLElement | null>>>({});

  const dueBeforeMs = new Date(dueBefore).getTime();
  const filtered = useMemo(
    () => applyFilters(optimisticLeads, { ...filters, status: [] }, dueBeforeMs),
    [optimisticLeads, filters, dueBeforeMs],
  );
  const byStatus = useMemo(() => {
    const m = Object.fromEntries(LEAD_STATUSES.map((s) => [s, [] as LeadRow[]])) as Record<LeadStatus, LeadRow[]>;
    for (const l of filtered) m[l.status].push(l);
    return m;
  }, [filtered]);
  const dueCount = leads.filter((l) => l.nextFollowUpAt && new Date(l.nextFollowUpAt).getTime() <= dueBeforeMs).length;

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    // Long-press to drag on touch, so swiping still scrolls the board.
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
    useSensor(KeyboardSensor),
  );

  function commit(lead: LeadRow, to: LeadStatus, lostReason?: string) {
    startTransition(async () => {
      applyMove({ id: lead.id, status: to });
      const res = await changeLeadStatus(ws, lead.id, to, lostReason);
      if (!res.ok) toast.error(res.error);
      else toast.success(`${lead.businessName} → ${LEAD_STATUS_LABEL[to]}`);
    });
  }

  function move(lead: LeadRow, to: LeadStatus) {
    if (lead.status === to) return;
    if (to === "LOST") setPendingLost(lead);
    else commit(lead, to);
  }

  function onDragStart(e: DragStartEvent) {
    setActiveId(String(e.active.id));
  }
  function onDragEnd(e: DragEndEvent) {
    setActiveId(null);
    const lead = optimisticLeads.find((l) => l.id === e.active.id);
    const to = e.over?.id as LeadStatus | undefined;
    if (lead && to) move(lead, to);
  }

  const activeLead = activeId ? optimisticLeads.find((l) => l.id === activeId) : null;

  return (
    <div className="flex flex-col gap-3">
      <LeadsToolbar leads={leads} filters={filters} onChange={setFilters} onReset={resetFilters} dueCount={dueCount} hideStatus />

      {/* Phone: jump between columns (they snap one per screen). */}
      <nav aria-label="Jump to column" className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 md:hidden">
        {LEAD_STATUSES.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => columnRefs.current[s]?.scrollIntoView({ behavior: "smooth", inline: "start", block: "nearest" })}
            className={cn(
              "inline-flex h-11 shrink-0 items-center gap-2 rounded-md border border-border bg-surface px-3 text-xs font-medium whitespace-nowrap hover:bg-raised",
            )}
          >
            <span aria-hidden className={cn("size-2 rounded-full", LEAD_STATUS_DOT[s])} />
            {LEAD_STATUS_LABEL[s]}
            <span className="text-muted-foreground tabular-nums">{byStatus[s].length}</span>
          </button>
        ))}
      </nav>

      <DndContext sensors={sensors} onDragStart={onDragStart} onDragEnd={onDragEnd} onDragCancel={() => setActiveId(null)}>
        <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-4 md:mx-0 md:snap-none md:px-0">
          {LEAD_STATUSES.map((status) => (
            <Column
              key={status}
              status={status}
              count={byStatus[status].length}
              registerRef={(el) => {
                columnRefs.current[status] = el;
              }}
            >
              {byStatus[status].map((lead) => (
                <DraggableCard key={lead.id} lead={lead} ws={ws} tz={tz} onMove={(to) => move(lead, to)} />
              ))}
            </Column>
          ))}
        </div>
        <DragOverlay>{activeLead ? <CardBody lead={activeLead} tz={tz} className="rotate-1 border-gold-fill bg-raised" /> : null}</DragOverlay>
      </DndContext>

      <LostReasonDialog
        open={pendingLost !== null}
        businessName={pendingLost?.businessName ?? ""}
        onCancel={() => setPendingLost(null)}
        onConfirm={(reason) => {
          if (pendingLost) commit(pendingLost, "LOST", reason);
          setPendingLost(null);
        }}
      />
    </div>
  );
}

function Column({
  status,
  count,
  registerRef,
  children,
}: {
  status: LeadStatus;
  count: number;
  registerRef: (el: HTMLElement | null) => void;
  children: React.ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  return (
    <section
      ref={(el) => {
        setNodeRef(el);
        registerRef(el);
      }}
      aria-label={`${LEAD_STATUS_LABEL[status]} (${count})`}
      className={cn(
        "flex w-[85vw] max-w-80 shrink-0 snap-start flex-col rounded-lg border border-border bg-background/60 sm:w-72",
        isOver && "border-gold-fill bg-raised/60",
      )}
    >
      <header className="flex items-center justify-between gap-2 px-3 pt-3 pb-2">
        <span className="type-label inline-flex items-center gap-2">
          <span aria-hidden className={cn("size-2 shrink-0 rounded-full", LEAD_STATUS_DOT[status])} />
          {LEAD_STATUS_LABEL[status]}
        </span>
        <span className="text-xs text-muted-foreground tabular-nums">{count}</span>
      </header>
      <div className="flex max-h-[calc(100dvh-17rem)] min-h-24 flex-col gap-2 overflow-y-auto px-2 pb-2">{children}</div>
    </section>
  );
}

function DraggableCard({ lead, ws, tz, onMove }: { lead: LeadRow; ws: string; tz: string; onMove: (to: LeadStatus) => void }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: lead.id });
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform) }}
      className={cn("touch-manipulation", isDragging && "opacity-40")}
      {...attributes}
      {...listeners}
    >
      <CardBody
        lead={lead}
        tz={tz}
        href={`/${ws}/leads/${lead.id}`}
        menu={
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                size="icon-xs"
                variant="ghost"
                className="-mt-1 -mr-1 shrink-0"
                aria-label={`Move ${lead.businessName} to…`}
                // Don't start a drag from the menu button.
                onPointerDown={(e) => e.stopPropagation()}
                onKeyDown={(e) => e.stopPropagation()}
              >
                <ArrowRightLeft className="size-3.5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>Move to…</DropdownMenuLabel>
              {LEAD_STATUSES.filter((s) => s !== lead.status).map((s) => (
                <DropdownMenuItem key={s} onSelect={() => onMove(s)}>
                  <StatusBadge status={s} />
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        }
      />
    </div>
  );
}

function CardBody({
  lead,
  tz,
  href,
  menu,
  className,
}: {
  lead: LeadRow;
  tz: string;
  href?: string;
  menu?: React.ReactNode;
  className?: string;
}) {
  const due = relativeDue(lead.nextFollowUpAt, tz);
  return (
    <article className={cn("flex flex-col gap-3 rounded-lg border border-border bg-card p-3 text-sm transition-colors hover:bg-raised", className)}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          {href ? (
            <Link
              href={href}
              className="block truncate rounded-sm font-medium hover:text-gold hover:underline"
              onPointerDown={(e) => e.stopPropagation()}
            >
              {lead.businessName}
            </Link>
          ) : (
            <span className="block truncate font-medium">{lead.businessName}</span>
          )}
          <span className="block truncate text-xs text-muted-foreground">
            {[lead.contactPerson, LEAD_TYPE_LABEL[lead.type], lead.country]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </div>
        {menu}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <StatusBadge status={lead.status} className="text-xs" />
        <span className="inline-flex flex-wrap items-center justify-end gap-2">
          <FlagBadges doNotContact={lead.doNotContact} emailBounced={lead.emailBounced} />
          {lead.instagram && <span className="max-w-32 truncate text-muted-foreground">@{lead.instagram}</span>}
        </span>
      </div>
      {(lead.productInterest || due) && (
        <div className="flex items-center justify-between gap-2 border-t border-border pt-2 text-xs text-muted-foreground">
          {lead.productInterest ? (
            <span className="inline-flex min-w-0 items-center gap-1">
              <Package className="size-3.5 shrink-0" aria-hidden />
              <span className="truncate">{lead.productInterest}</span>
            </span>
          ) : (
            <span />
          )}
          {due && (
            <span
              className={cn(
                "inline-flex shrink-0 items-center gap-1",
                due.overdue ? "font-medium text-destructive" : due.today ? "font-medium text-gold" : "text-muted-foreground",
              )}
            >
              <BellRing className="size-3.5" aria-hidden />
              {due.label}
            </span>
          )}
        </div>
      )}
    </article>
  );
}
