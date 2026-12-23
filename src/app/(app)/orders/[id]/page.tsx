import { Copy, FileDown, PackageCheck, Pencil } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { LocalTime } from "@/components/app/local-time";
import { OrderActions } from "@/components/app/order-actions";
import { ExpectedDate, OrderBadge } from "@/components/app/orders";
import { ReceiptList } from "@/components/app/receipts";
import { PageHeader, Panel } from "@/components/app/page";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getDb } from "@/db";
import { formatMoney } from "@/lib/money";
import { canMoveTo, orderEventLabels, orderName } from "@/lib/orders";
import { can } from "@/lib/permissions";
import { formatQuantity } from "@/lib/stock";
import { orNotFound } from "@/server/page";
import { getOrder } from "@/server/services/orders";
import { listReceipts } from "@/server/services/receiving";
import { requirePageAccess } from "@/server/session";

export const metadata: Metadata = { title: "Purchase order" };

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { ctx, workspace } = await requirePageAccess("orders.receive");
  const { id } = await params;
  const db = await getDb();
  const { order, supplier, location, items, events, totalMinor } = await orNotFound(id, () => getOrder(db, ctx, id));
  const receipts = await listReceipts(db, ctx, id);
  const canManage = can(ctx.role, "orders.manage");
  const money = (amount: bigint) => formatMoney(amount, workspace.currency);
  const name = orderName(order.number);

  return (
    <>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-3">
            {name} <OrderBadge status={order.status} />
          </span>
        }
        back={{ href: "/orders", label: "Purchase orders" }}
        actions={
          <>
            <Button asChild variant="outline">
              <a href={`/orders/${id}/pdf`} download={`${name}.pdf`}>
                <FileDown aria-hidden="true" /> PDF
              </a>
            </Button>
            {canManage && (
              <>
                <Button asChild variant="outline">
                  <Link href={`/orders/new?copy=${id}`}>
                    <Copy aria-hidden="true" /> Copy
                  </Link>
                </Button>
                {order.status === "draft" && (
                  <Button asChild variant="outline">
                    <Link href={`/orders/${id}/edit`}>
                      <Pencil aria-hidden="true" /> Edit
                    </Link>
                  </Button>
                )}
                <OrderActions id={id} version={order.version} status={order.status} />
              </>
            )}
            {canMoveTo(order.status, "received") && (
              <Button asChild>
                <Link href={`/orders/${id}/receive`}>
                  <PackageCheck aria-hidden="true" /> Receive
                </Link>
              </Button>
            )}
          </>
        }
      />
      {canManage && order.status === "approved" && (
        <p className="mb-4 rounded-lg bg-muted px-4 py-2.5">
          Download the PDF and send it to {supplier.name} yourself. Then mark the order as sent.
        </p>
      )}

      <Panel>
        <dl className="grid gap-x-4 gap-y-5 p-4 sm:grid-cols-3 sm:p-5">
          <div className="min-w-0">
            <dt className="text-sm text-muted-foreground">Supplier</dt>
            <dd className="mt-0.5 font-medium">
              {canManage ? (
                <Link href={`/suppliers/${supplier.id}`} className="text-primary hover:underline">
                  {supplier.name}
                </Link>
              ) : (
                supplier.name
              )}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-sm text-muted-foreground">Deliver to</dt>
            <dd className="mt-0.5 font-medium">{location.name}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted-foreground">Expected on</dt>
            <dd className="mt-0.5 font-medium">
              <ExpectedDate order={order} />
            </dd>
          </div>
        </dl>
      </Panel>

      <Panel className="mt-4 overflow-hidden" title="Products">
        <Table className="hidden sm:table">
          <TableHeader>
            <TableRow>
              <TableHead className="pl-5">Product</TableHead>
              <TableHead className="text-right">Ordered</TableHead>
              <TableHead className="text-right">Received</TableHead>
              <TableHead className="text-right">Cost for one</TableHead>
              <TableHead className="pr-5 text-right">Total</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((item) => (
              <TableRow key={item.id}>
                <TableCell className="pl-5 whitespace-normal">
                  <Link href={`/products/${item.productId}`} className="font-medium hover:underline">
                    {item.name}
                  </Link>
                  <p className="font-mono text-xs text-muted-foreground">{item.sku}</p>
                </TableCell>
                <TableCell className="text-right tabular-nums">{formatQuantity(item.quantity)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatQuantity(item.receivedQuantity)}</TableCell>
                <TableCell className="text-right tabular-nums">{money(item.unitCostMinor)}</TableCell>
                <TableCell className="pr-5 text-right font-medium tabular-nums">
                  {money(item.unitCostMinor * BigInt(item.quantity))}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <ul className="divide-y sm:hidden">
          {items.map((item) => (
            <li key={item.id} className="px-4 py-3">
              <p className="flex justify-between gap-3 font-medium">
                <Link href={`/products/${item.productId}`} className="min-w-0 hover:underline">
                  {item.name}
                </Link>
                <span className="tabular-nums">{money(item.unitCostMinor * BigInt(item.quantity))}</span>
              </p>
              <p className="flex justify-between gap-3 text-sm text-muted-foreground">
                <span>
                  {formatQuantity(item.quantity)} at {money(item.unitCostMinor)}
                </span>
                <span>{formatQuantity(item.receivedQuantity)} received</span>
              </p>
            </li>
          ))}
        </ul>
        <p className="flex items-baseline justify-end gap-4 border-t px-4 py-3 sm:px-5">
          <span className="text-muted-foreground">Order total</span>
          <span className="text-lg font-semibold">{money(totalMinor)}</span>
        </p>
      </Panel>

      {receipts.length > 0 && <ReceiptList receipts={receipts} currency={workspace.currency} />}

      <div className="mt-4 grid items-start gap-4 lg:grid-cols-2">
        <Panel title="What happened">
          <ol className="divide-y">
            {events.map((event) => (
              <li key={event.id} className="flex flex-wrap justify-between gap-x-4 px-4 py-2.5 sm:px-5">
                <span>{orderEventLabels[event.action] ?? event.action}</span>
                <span className="text-sm text-muted-foreground">
                  {event.userName}, <LocalTime value={event.createdAt} />
                </span>
              </li>
            ))}
          </ol>
        </Panel>
        {order.notes && (
          <Panel title="Notes for the supplier">
            <p className="p-4 whitespace-pre-line sm:p-5">{order.notes}</p>
          </Panel>
        )}
      </div>
    </>
  );
}
