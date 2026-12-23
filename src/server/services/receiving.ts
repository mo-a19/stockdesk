import { and, asc, desc, eq, inArray } from "drizzle-orm";
import type { Database } from "@/db";
import { locations, purchaseOrderItems, purchaseOrders, receiptItems, receipts } from "@/db/schema";
import { landedCosts } from "@/lib/landed-cost";
import { canMoveTo, orderName, orderStatusLabels } from "@/lib/orders";
import type { ReceiptInput } from "@/lib/validation/orders";
import { type Ctx, requirePermission } from "../context";
import { AppError, type FieldErrors, notFound } from "../errors";
import { logOrderEvent, visibleTo } from "./orders";
import { changeStock } from "./stock";

/**
 * Books a delivery into stock.
 *
 * The receipt, the stock, the history and the order status are saved together
 * or not at all. The order row is locked first, so two deliveries for the same
 * order are handled one after the other and can't add up to more than ordered.
 * Returns the id of the receipt. Sending the same form again returns the first one.
 */
export async function receiveOrder(db: Database, ctx: Ctx, orderId: string, input: ReceiptInput): Promise<string> {
  requirePermission(ctx, "orders.receive");
  return db.transaction(async (tx) => {
    const [order] = await tx
      .select()
      .from(purchaseOrders)
      .where(and(visibleTo(ctx), eq(purchaseOrders.id, orderId)))
      .for("update");
    if (!order) throw notFound("order");

    const [saved] = await tx
      .select({ id: receipts.id })
      .from(receipts)
      .where(
        and(
          eq(receipts.workspaceId, ctx.workspaceId),
          eq(receipts.orderId, orderId),
          eq(receipts.requestId, input.requestId),
        ),
      );
    if (saved) return saved.id;

    if (!canMoveTo(order.status, "received")) {
      throw new AppError(
        "conflict",
        `This order is ${orderStatusLabels[order.status].toLowerCase()}, so nothing can be received for it.`,
      );
    }
    if (order.version !== input.version) {
      throw new AppError(
        "conflict",
        "Someone changed this order or received a delivery in the meantime. Reload the page and check what is still missing.",
      );
    }

    const orderItems = await tx
      .select()
      .from(purchaseOrderItems)
      .where(and(eq(purchaseOrderItems.workspaceId, ctx.workspaceId), eq(purchaseOrderItems.orderId, orderId)));
    const problems: FieldErrors = {};
    const lines = input.items.map(({ orderItemId, quantity }) => {
      const item = orderItems.find((row) => row.id === orderItemId);
      if (!item) throw notFound("product on this order");
      const missing = item.quantity - item.receivedQuantity;
      if (quantity > missing) {
        problems[orderItemId] =
          missing === 0 ? "Everything ordered has already arrived." : `Only ${missing} left to receive.`;
      }
      return { item, quantity, unitCostMinor: item.unitCostMinor };
    });
    if (Object.keys(problems).length > 0) {
      throw new AppError("conflict", "You can't receive more than you ordered.", problems);
    }

    // The location first, then products in a fixed order, like everywhere stock is changed.
    const [location] = await tx
      .select({ id: locations.id })
      .from(locations)
      .where(and(eq(locations.workspaceId, ctx.workspaceId), eq(locations.id, order.locationId)))
      .for("share");
    if (!location) throw notFound("location");

    const costs = landedCosts(lines, input.shippingMinor, input.dutyMinor);
    const [receipt] = await tx
      .insert(receipts)
      .values({
        workspaceId: ctx.workspaceId,
        orderId,
        locationId: order.locationId,
        shippingMinor: input.shippingMinor,
        dutyMinor: input.dutyMinor,
        note: input.note,
        userId: ctx.userId,
        userName: ctx.userName,
        requestId: input.requestId,
      })
      .returning({ id: receipts.id });
    await tx.insert(receiptItems).values(
      lines.map(({ item, quantity }, i) => ({
        workspaceId: ctx.workspaceId,
        receiptId: receipt.id,
        orderItemId: item.id,
        productId: item.productId,
        quantity,
        goodsMinor: costs[i].goodsMinor,
        shippingMinor: costs[i].shippingMinor,
        dutyMinor: costs[i].dutyMinor,
      })),
    );

    const sorted = lines
      .map((line, i) => ({ ...line, cost: costs[i].totalMinor }))
      .sort((a, b) => (a.item.productId < b.item.productId ? -1 : 1));
    for (const { item, quantity, cost } of sorted) {
      await changeStock(tx, ctx, {
        productId: item.productId,
        locationId: order.locationId,
        quantity: { change: quantity },
        type: "receipt",
        reason: "receipt",
        note: orderName(order.number),
        incomingValueMinor: cost,
        receiptId: receipt.id,
      });
      await tx
        .update(purchaseOrderItems)
        .set({ receivedQuantity: item.receivedQuantity + quantity })
        .where(eq(purchaseOrderItems.id, item.id));
    }

    const complete = orderItems.every((item) => {
      const now = lines.find((line) => line.item.id === item.id)?.quantity ?? 0;
      return item.receivedQuantity + now === item.quantity;
    });
    await tx
      .update(purchaseOrders)
      .set({ status: complete ? "received" : "partly_received", version: order.version + 1 })
      .where(eq(purchaseOrders.id, orderId));
    await logOrderEvent(tx, ctx, orderId, complete ? "received_all" : "received_part");
    return receipt.id;
  });
}

/** Every delivery of one order, newest first, with the true cost per product. */
export async function listReceipts(db: Database, ctx: Ctx, orderId: string) {
  requirePermission(ctx, "orders.receive");
  const rows = await db
    .select()
    .from(receipts)
    .where(and(eq(receipts.workspaceId, ctx.workspaceId), eq(receipts.orderId, orderId)))
    .orderBy(desc(receipts.createdAt), desc(receipts.id));
  if (rows.length === 0) return [];
  const items = await db
    .select({
      receiptId: receiptItems.receiptId,
      orderItemId: receiptItems.orderItemId,
      name: purchaseOrderItems.name,
      quantity: receiptItems.quantity,
      goodsMinor: receiptItems.goodsMinor,
      shippingMinor: receiptItems.shippingMinor,
      dutyMinor: receiptItems.dutyMinor,
    })
    .from(receiptItems)
    .innerJoin(purchaseOrderItems, eq(purchaseOrderItems.id, receiptItems.orderItemId))
    .where(
      and(
        eq(receiptItems.workspaceId, ctx.workspaceId),
        inArray(
          receiptItems.receiptId,
          rows.map((row) => row.id),
        ),
      ),
    )
    .orderBy(asc(purchaseOrderItems.position));
  return rows.map((row) => ({
    ...row,
    items: items
      .filter((item) => item.receiptId === row.id)
      .map((item) => ({ ...item, totalMinor: item.goodsMinor + item.shippingMinor + item.dutyMinor })),
  }));
}

export type Receipt = Awaited<ReturnType<typeof listReceipts>>[number];
