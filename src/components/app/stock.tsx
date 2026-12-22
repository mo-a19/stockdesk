import { cn } from "cn";
import { Badge } from "@/components/ui/badge";
import { formatQuantity, type StockStatus, stockStatus } from "@/lib/stock";

const labels: Record<StockStatus, string> = { out: "Out of stock", low: "Low", ok: "In stock" };

export function StockBadge({ quantity, reorderLevel }: { quantity: number; reorderLevel: number }) {
  const status = stockStatus(quantity, reorderLevel);
  return (
    <Badge
      className={cn(
        status === "out" && "bg-destructive-soft text-destructive",
        status === "low" && "bg-warning-soft text-warning",
        status === "ok" && "bg-success-soft text-success",
      )}
    >
      {labels[status]}
    </Badge>
  );
}

/** A shelf that fills up. The small mark shows the reorder level. */
export function StockGauge({
  quantity,
  reorderLevel,
  className,
}: {
  quantity: number;
  reorderLevel: number;
  className?: string;
}) {
  const status = stockStatus(quantity, reorderLevel);
  const full = Math.max(reorderLevel * 3, quantity, 1);
  const percent = (n: number) => `${Math.min(100, (n / full) * 100)}%`;
  return (
    <div
      role="img"
      aria-label={`${formatQuantity(quantity)} in stock${reorderLevel ? `, reorder at ${formatQuantity(reorderLevel)}` : ""}`}
      className={cn("relative h-2 w-full rounded-[2px] bg-muted-foreground/20", className)}
    >
      {quantity > 0 && (
        <div
          className={cn(
            "h-full min-w-1 rounded-[2px]",
            status === "low" ? "bg-warning-fill" : "bg-primary",
          )}
          style={{ width: percent(quantity) }}
        />
      )}
      {reorderLevel > 0 && (
        <div
          className={cn("absolute -inset-y-1 w-0.5", status === "out" ? "bg-destructive" : "bg-foreground")}
          style={{ left: percent(reorderLevel) }}
        />
      )}
    </div>
  );
}
