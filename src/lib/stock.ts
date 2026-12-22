import type { MovementType } from "@/db/schema";

export const stockInReasons = {
  opening: "Opening stock",
  returned: "Customer return",
  found: "Found",
  other_in: "Other",
} as const;

export const stockOutReasons = {
  sold: "Sold",
  used: "Used",
  damaged: "Damaged",
  lost: "Lost",
  other_out: "Other",
} as const;

const reasonLabels: Record<string, string> = {
  ...stockInReasons,
  ...stockOutReasons,
  count: "Stock count",
  transfer: "Transfer",
  receipt: "Delivery",
};

export const reasonLabel = (reason: string) => reasonLabels[reason] ?? reason;

export const movementLabels: Record<MovementType, string> = {
  in: "Added",
  out: "Removed",
  count: "Counted",
  transfer_in: "Moved in",
  transfer_out: "Moved out",
  receipt: "Received",
};

export type StockStatus = "out" | "low" | "ok";

/** A reorder level of 0 means "don't warn me", but no stock is always shown. */
export function stockStatus(quantity: number, reorderLevel: number): StockStatus {
  if (quantity === 0) return "out";
  return reorderLevel > 0 && quantity <= reorderLevel ? "low" : "ok";
}

export const formatQuantity = (quantity: number) => new Intl.NumberFormat("en-US").format(quantity);
export const formatChange = (change: number) => (change > 0 ? `+${formatQuantity(change)}` : formatQuantity(change).replace("-", "\u2212"));
