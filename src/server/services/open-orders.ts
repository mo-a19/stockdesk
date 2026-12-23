import { and, asc, eq, inArray, type SQL } from "drizzle-orm";
import type { Database } from "@/db";
import { purchaseOrderItems, purchaseOrders } from "@/db/schema";
import { openStatuses, orderName } from "@/lib/orders";
import type { Ctx } from "../context";

type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];

/** Unfinished orders that use a product, location or supplier. */
export async function openOrderNumbers(
  tx: Tx,
  ctx: Ctx,
  filter: { productId?: string; locationId?: string; supplierId?: string },
): Promise<number[]> {
  const where: (SQL | undefined)[] = [
    eq(purchaseOrders.workspaceId, ctx.workspaceId),
    inArray(purchaseOrders.status, [...openStatuses]),
    filter.locationId ? eq(purchaseOrders.locationId, filter.locationId) : undefined,
    filter.supplierId ? eq(purchaseOrders.supplierId, filter.supplierId) : undefined,
    filter.productId
      ? inArray(
          purchaseOrders.id,
          tx
            .select({ id: purchaseOrderItems.orderId })
            .from(purchaseOrderItems)
            .where(
              and(
                eq(purchaseOrderItems.workspaceId, ctx.workspaceId),
                eq(purchaseOrderItems.productId, filter.productId),
              ),
            ),
        )
      : undefined,
  ];
  const rows = await tx
    .select({ number: purchaseOrders.number })
    .from(purchaseOrders)
    .where(and(...where))
    .orderBy(asc(purchaseOrders.number));
  return rows.map((row) => row.number);
}

export function openOrdersMessage(start: string, numbers: number[]): string {
  const names = numbers.slice(0, 3).map(orderName).join(", ");
  const more = numbers.length > 3 ? ` and ${numbers.length - 3} more` : "";
  return `${start} on an open order (${names}${more}). Finish or cancel it first.`;
}
