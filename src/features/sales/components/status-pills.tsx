import type { OrderStatus, QuoteStatus } from "@prisma/client";
import { StatusDot } from "@/components/ui/status-dot";
import { ORDER_STATUS_LABEL, QUOTE_STATUS_LABEL } from "@/features/sales/schemas";

// Quote and order states reuse the lead pipeline's status hues (dot + label).
const QUOTE_DOT: Record<QuoteStatus, string> = {
  DRAFT: "bg-status-not-contacted",
  SENT: "bg-status-messaged",
  ACCEPTED: "bg-status-order",
  REJECTED: "bg-status-lost",
};

const ORDER_DOT: Record<OrderStatus, string> = {
  CONFIRMED: "bg-status-messaged",
  IN_PRODUCTION: "bg-status-quoted",
  QC: "bg-status-replied",
  SHIPPED: "bg-status-sample-sent",
  DELIVERED: "bg-status-order",
  CANCELLED: "bg-status-lost",
};

export const QuoteStatusPill = ({ status }: { status: QuoteStatus }) => (
  <StatusDot dotClassName={QUOTE_DOT[status]}>{QUOTE_STATUS_LABEL[status]}</StatusDot>
);
export const OrderStatusPill = ({ status }: { status: OrderStatus }) => (
  <StatusDot dotClassName={ORDER_DOT[status]} className={status === "CANCELLED" ? "text-muted-foreground" : undefined}>
    {ORDER_STATUS_LABEL[status]}
  </StatusDot>
);
