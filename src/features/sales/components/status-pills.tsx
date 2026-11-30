import type { OrderStatus, QuoteStatus } from "@prisma/client";
import { ORDER_STATUS_LABEL, QUOTE_STATUS_LABEL } from "@/features/sales/schemas";
import { cn } from "@/lib/utils";

const pill = "inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap";

const QUOTE_CLASS: Record<QuoteStatus, string> = {
  DRAFT: "bg-muted text-muted-foreground",
  SENT: "bg-tone-ink-soft text-tone-ink",
  ACCEPTED: "bg-tone-olive-soft text-tone-olive",
  REJECTED: "bg-tone-oxblood-soft text-tone-oxblood",
};

const ORDER_CLASS: Record<OrderStatus, string> = {
  CONFIRMED: "bg-tone-ink-soft text-tone-ink",
  IN_PRODUCTION: "bg-tone-tan-soft text-tone-tan",
  QC: "bg-tone-ochre-soft text-tone-ochre",
  SHIPPED: "bg-tone-saddle-soft text-tone-saddle",
  DELIVERED: "bg-tone-olive-soft text-tone-olive",
  CANCELLED: "bg-muted text-muted-foreground line-through",
};

export const QuoteStatusPill = ({ status }: { status: QuoteStatus }) => <span className={cn(pill, QUOTE_CLASS[status])}>{QUOTE_STATUS_LABEL[status]}</span>;
export const OrderStatusPill = ({ status }: { status: OrderStatus }) => <span className={cn(pill, ORDER_CLASS[status])}>{ORDER_STATUS_LABEL[status]}</span>;
