import { cn } from "cn";
import Link from "next/link";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { OrderStatus } from "@/db/schema";
import { formatMoney } from "@/lib/money";
import { formatDay, isLate, orderName, orderStatusLabels } from "@/lib/orders";
import { LocalTime } from "./local-time";

const badge = "inline-flex h-6 shrink-0 items-center rounded-full px-2.5 text-xs font-medium whitespace-nowrap";

const statusStyles: Record<OrderStatus, string> = {
  draft: "border border-dashed border-muted-foreground/60 text-muted-foreground",
  approved: "border border-primary/50 text-primary",
  sent: "bg-primary text-primary-foreground",
  partly_received: "bg-warning-soft text-warning",
  received: "bg-success-soft text-success",
  cancelled: "bg-muted text-muted-foreground line-through",
};

export function OrderBadge({ status }: { status: OrderStatus }) {
  return <span className={cn(badge, statusStyles[status])}>{orderStatusLabels[status]}</span>;
}

export function ExpectedDate({ order }: { order: { status: OrderStatus; expectedOn: string | null } }) {
  if (!order.expectedOn) return <span className="text-muted-foreground">Not set</span>;
  const late = isLate(order);
  return (
    <span className={cn("whitespace-nowrap", late && "font-medium text-destructive")}>
      {formatDay(order.expectedOn)}
      {late && " (late)"}
    </span>
  );
}

type Row = {
  id: string;
  number: number;
  status: OrderStatus;
  supplierName: string;
  expectedOn: string | null;
  createdAt: Date;
  totalMinor: bigint;
};

export function OrderList({ rows, currency, hideSupplier }: { rows: Row[]; currency: string; hideSupplier?: boolean }) {
  return (
    <>
      <Table className="hidden md:table">
        <TableHeader>
          <TableRow>
            <TableHead className="pl-5">Order</TableHead>
            {!hideSupplier && <TableHead>Supplier</TableHead>}
            <TableHead>Status</TableHead>
            <TableHead>Created</TableHead>
            <TableHead>Expected</TableHead>
            <TableHead className="pr-5 text-right">Total</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((order) => (
            <TableRow key={order.id} className="relative">
              <TableCell className="pl-5">
                <Link href={`/orders/${order.id}`} className="font-medium after:absolute after:inset-0 hover:underline">
                  {orderName(order.number)}
                </Link>
              </TableCell>
              {!hideSupplier && <TableCell className="whitespace-normal">{order.supplierName}</TableCell>}
              <TableCell>
                <OrderBadge status={order.status} />
              </TableCell>
              <TableCell className="text-muted-foreground">
                <LocalTime value={order.createdAt} />
              </TableCell>
              <TableCell>
                <ExpectedDate order={order} />
              </TableCell>
              <TableCell className="pr-5 text-right font-medium tabular-nums">
                {formatMoney(order.totalMinor, currency)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <ul className="divide-y md:hidden">
        {rows.map((order) => (
          <li key={order.id}>
            <Link href={`/orders/${order.id}`} className="flex flex-col gap-1 px-4 py-3 hover:bg-muted/50">
              <span className="flex items-center justify-between gap-3">
                <span className="font-medium">{orderName(order.number)}</span>
                <OrderBadge status={order.status} />
              </span>
              <span className="flex justify-between gap-3">
                <span className="min-w-0 truncate">
                  {hideSupplier ? <LocalTime value={order.createdAt} /> : order.supplierName}
                </span>
                <span className="font-medium tabular-nums">{formatMoney(order.totalMinor, currency)}</span>
              </span>
              {order.expectedOn && (
                <span className="text-sm text-muted-foreground">
                  Expected <ExpectedDate order={order} />
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
