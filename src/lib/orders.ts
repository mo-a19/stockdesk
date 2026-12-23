import type { OrderStatus } from "@/db/schema";

export const orderStatusLabels: Record<OrderStatus, string> = {
  draft: "Draft",
  approved: "Approved",
  sent: "Sent",
  partly_received: "Partly received",
  received: "Received",
  cancelled: "Cancelled",
};

/** The only status changes that are allowed. Receiving goods makes the last two steps. */
const nextStatuses: Record<OrderStatus, readonly OrderStatus[]> = {
  draft: ["approved", "cancelled"],
  approved: ["sent", "cancelled"],
  sent: ["partly_received", "received", "cancelled"],
  partly_received: ["partly_received", "received", "cancelled"],
  received: [],
  cancelled: [],
};

export const canMoveTo = (from: OrderStatus, to: OrderStatus) => nextStatuses[from].includes(to);

/** Orders that are not finished yet. */
export const openStatuses = ["draft", "approved", "sent", "partly_received"] as const satisfies OrderStatus[];
/** Orders where goods are still on their way. */
export const incomingStatuses = ["sent", "partly_received"] as const satisfies OrderStatus[];

export const orderName = (number: number) => `PO-${number}`;

export const orderEventLabels: Record<string, string> = {
  created: "Created the draft",
  edited: "Changed the draft",
  approved: "Approved the order",
  sent: "Marked it as sent",
  received_part: "Received part of the order",
  received_all: "Received everything",
  cancelled: "Cancelled the order",
};

/** Dates without a time, like "2026-01-31". Read as UTC so the day never shifts. */
export const formatDay = (day: string) =>
  new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));

export function dayFromNow(days: number, now = new Date()): string {
  return new Date(now.getTime() + days * 86_400_000).toISOString().slice(0, 10);
}

export const isLate = (order: { status: OrderStatus; expectedOn: string | null }, today = dayFromNow(0)) =>
  order.expectedOn !== null &&
  order.expectedOn < today &&
  (incomingStatuses as readonly OrderStatus[]).includes(order.status);
