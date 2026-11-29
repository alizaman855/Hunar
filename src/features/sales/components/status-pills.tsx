import type { OrderStatus, QuoteStatus } from "@prisma/client";
import { ORDER_STATUS_LABEL, QUOTE_STATUS_LABEL } from "@/features/sales/schemas";
import { cn } from "@/lib/utils";

const pill = "inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap";

const QUOTE_CLASS: Record<QuoteStatus, string> = {
  DRAFT: "bg-muted text-muted-foreground",
  SENT: "bg-sky-500/15 text-sky-700 dark:text-sky-300",
  ACCEPTED: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  REJECTED: "bg-rose-500/15 text-rose-700 dark:text-rose-300",
};

const ORDER_CLASS: Record<OrderStatus, string> = {
  CONFIRMED: "bg-sky-500/15 text-sky-700 dark:text-sky-300",
  IN_PRODUCTION: "bg-amber-500/15 text-amber-800 dark:text-amber-300",
  QC: "bg-violet-500/15 text-violet-700 dark:text-violet-300",
  SHIPPED: "bg-orange-500/15 text-orange-800 dark:text-orange-300",
  DELIVERED: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  CANCELLED: "bg-muted text-muted-foreground line-through",
};

export const QuoteStatusPill = ({ status }: { status: QuoteStatus }) => <span className={cn(pill, QUOTE_CLASS[status])}>{QUOTE_STATUS_LABEL[status]}</span>;
export const OrderStatusPill = ({ status }: { status: OrderStatus }) => <span className={cn(pill, ORDER_CLASS[status])}>{ORDER_STATUS_LABEL[status]}</span>;
