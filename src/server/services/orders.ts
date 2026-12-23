import { and, asc, count, desc, eq, ilike, inArray, or, type SQL, sql } from "drizzle-orm";
import type { Database } from "@/db";
import {
  locations,
  type OrderStatus,
  products,
  purchaseOrderEvents,
  purchaseOrderItems,
  purchaseOrders,
  supplierProducts,
  suppliers,
  workspaces,
} from "@/db/schema";
import { can } from "@/lib/permissions";
import { canMoveTo, dayFromNow, orderStatusLabels } from "@/lib/orders";
import type { OrderInput } from "@/lib/validation/orders";
import { type Ctx, requirePermission } from "../context";
import { AppError, notFound } from "../errors";

export type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];

export const ORDERS_PER_PAGE = 25;

export type OrderFilters = {
  q?: string;
  status?: OrderStatus | "open";
  supplierId?: string;
  page?: number;
  pageSize?: number;
};

/** Staff only see orders they may have to receive. Drafts and approvals are for managers. */
export const visibleTo = (ctx: Ctx): SQL | undefined =>
  and(
    eq(purchaseOrders.workspaceId, ctx.workspaceId),
    can(ctx.role, "orders.manage")
      ? undefined
      : inArray(purchaseOrders.status, ["sent", "partly_received", "received"]),
  );

const totalMinor = sql<string>`(
  select coalesce(sum(${purchaseOrderItems.quantity}::numeric * ${purchaseOrderItems.unitCostMinor}), 0)
  from ${purchaseOrderItems} where ${purchaseOrderItems.orderId} = ${purchaseOrders.id}
)`.mapWith(BigInt);

export async function listOrders(db: Database, ctx: Ctx, filters: OrderFilters = {}) {
  requirePermission(ctx, "orders.receive");
  const text = filters.q?.trim();
  const number = text && /^(?:po-?)?(\d{1,15})$/i.exec(text)?.[1];
  const where = and(
    visibleTo(ctx),
    filters.status === "open"
      ? inArray(purchaseOrders.status, ["draft", "approved", "sent", "partly_received"])
      : filters.status
        ? eq(purchaseOrders.status, filters.status)
        : undefined,
    filters.supplierId ? eq(purchaseOrders.supplierId, filters.supplierId) : undefined,
    text
      ? or(
          ilike(suppliers.name, `%${text.replace(/[\\%_]/g, "\\$&")}%`),
          number ? eq(purchaseOrders.number, Number(number)) : undefined,
        )
      : undefined,
  );
  const joinSupplier = and(
    eq(suppliers.workspaceId, purchaseOrders.workspaceId),
    eq(suppliers.id, purchaseOrders.supplierId),
  );
  const size = filters.pageSize ?? ORDERS_PER_PAGE;
  const [{ total }] = await db
    .select({ total: count() })
    .from(purchaseOrders)
    .innerJoin(suppliers, joinSupplier)
    .where(where);
  const pages = Math.max(1, Math.ceil(total / size));
  const page = Math.min(Math.max(1, filters.page ?? 1), pages);
  const rows = await db
    .select({
      id: purchaseOrders.id,
      number: purchaseOrders.number,
      status: purchaseOrders.status,
      supplierName: suppliers.name,
      expectedOn: purchaseOrders.expectedOn,
      createdAt: purchaseOrders.createdAt,
      totalMinor,
    })
    .from(purchaseOrders)
    .innerJoin(suppliers, joinSupplier)
    .where(where)
    .orderBy(desc(purchaseOrders.number))
    .limit(size)
    .offset((page - 1) * size);
  return { rows, total, page, pages };
}

export async function getOrder(db: Database, ctx: Ctx, id: string) {
  requirePermission(ctx, "orders.receive");
  const [found] = await db
    .select({ order: purchaseOrders, supplier: suppliers, location: locations })
    .from(purchaseOrders)
    .innerJoin(
      suppliers,
      and(eq(suppliers.workspaceId, purchaseOrders.workspaceId), eq(suppliers.id, purchaseOrders.supplierId)),
    )
    .innerJoin(
      locations,
      and(eq(locations.workspaceId, purchaseOrders.workspaceId), eq(locations.id, purchaseOrders.locationId)),
    )
    .where(and(visibleTo(ctx), eq(purchaseOrders.id, id)));
  if (!found) throw notFound("order");
  const items = await db
    .select()
    .from(purchaseOrderItems)
    .where(and(eq(purchaseOrderItems.workspaceId, ctx.workspaceId), eq(purchaseOrderItems.orderId, id)))
    .orderBy(asc(purchaseOrderItems.position));
  const events = await db
    .select()
    .from(purchaseOrderEvents)
    .where(and(eq(purchaseOrderEvents.workspaceId, ctx.workspaceId), eq(purchaseOrderEvents.orderId, id)))
    .orderBy(desc(purchaseOrderEvents.sequence));
  const total = items.reduce((sum, item) => sum + item.unitCostMinor * BigInt(item.quantity), 0n);
  return { ...found, items, events, totalMinor: total };
}

export type OrderDetails = Awaited<ReturnType<typeof getOrder>>;

/** What the order form needs: suppliers with their prices, products and locations. */
export async function getOrderChoices(db: Database, ctx: Ctx) {
  requirePermission(ctx, "orders.manage");
  const supplierRows = await db
    .select({ id: suppliers.id, name: suppliers.name, leadTimeDays: suppliers.leadTimeDays })
    .from(suppliers)
    .where(and(eq(suppliers.workspaceId, ctx.workspaceId), sql`${suppliers.archivedAt} is null`))
    .orderBy(asc(sql`lower(${suppliers.name})`));
  const prices = await db
    .select({
      supplierId: supplierProducts.supplierId,
      productId: supplierProducts.productId,
      costMinor: supplierProducts.costMinor,
    })
    .from(supplierProducts)
    .where(eq(supplierProducts.workspaceId, ctx.workspaceId));
  return { suppliers: supplierRows, prices };
}

export const logOrderEvent = (tx: Tx, ctx: Ctx, orderId: string, action: string) =>
  tx.insert(purchaseOrderEvents).values({
    workspaceId: ctx.workspaceId,
    orderId,
    action,
    userId: ctx.userId,
    userName: ctx.userName,
  });

/**
 * Checks that everything on the order belongs to this company and is in use,
 * and locks it so it can't be archived while the order is saved.
 */
async function prepareItems(tx: Tx, ctx: Ctx, input: OrderInput) {
  const [supplier] = await tx
    .select()
    .from(suppliers)
    .where(and(eq(suppliers.workspaceId, ctx.workspaceId), eq(suppliers.id, input.supplierId)))
    .for("share");
  if (!supplier || supplier.archivedAt) {
    throw new AppError("invalid", "Please check the highlighted fields.", { supplierId: "Choose a supplier in use." });
  }
  const ids = input.items.map((item) => item.productId);
  const rows = await tx
    .select()
    .from(products)
    .where(and(eq(products.workspaceId, ctx.workspaceId), inArray(products.id, ids)))
    .orderBy(asc(products.id))
    .for("share");
  const [location] = await tx
    .select()
    .from(locations)
    .where(and(eq(locations.workspaceId, ctx.workspaceId), eq(locations.id, input.locationId)))
    .for("share");
  if (!location || location.archivedAt) {
    throw new AppError("invalid", "Please check the highlighted fields.", { locationId: "Choose a location in use." });
  }
  const codes = await tx
    .select()
    .from(supplierProducts)
    .where(
      and(
        eq(supplierProducts.workspaceId, ctx.workspaceId),
        eq(supplierProducts.supplierId, input.supplierId),
        inArray(supplierProducts.productId, ids),
      ),
    );
  return input.items.map((item, position) => {
    const product = rows.find((row) => row.id === item.productId);
    if (!product) throw notFound("product");
    if (product.archivedAt) {
      throw new AppError("conflict", `${product.name} is archived. Remove it from the order or restore it first.`);
    }
    return {
      ...item,
      workspaceId: ctx.workspaceId,
      position,
      sku: product.sku,
      name: product.name,
      supplierSku: codes.find((code) => code.productId === item.productId)?.supplierSku ?? "",
    };
  });
}

const orderFields = ({ supplierId, locationId, expectedOn, notes }: OrderInput) => ({
  supplierId,
  locationId,
  expectedOn,
  notes,
});

/** Saves a new draft. Sending the same request again returns the first order. */
export async function createOrder(db: Database, ctx: Ctx, requestId: string, input: OrderInput): Promise<string> {
  requirePermission(ctx, "orders.manage");
  return db.transaction(async (tx) => {
    const number = await lockOrderNumber(tx, ctx);
    const [existing] = await tx
      .select({ id: purchaseOrders.id })
      .from(purchaseOrders)
      .where(and(eq(purchaseOrders.workspaceId, ctx.workspaceId), eq(purchaseOrders.requestId, requestId)));
    if (existing) return existing.id;
    return insertDraft(tx, ctx, number, requestId, input);
  });
}

/** Locks the company row, so order numbers stay unique and a repeated request waits here. */
export async function lockOrderNumber(tx: Tx, ctx: Ctx): Promise<number> {
  const [workspace] = await tx
    .select({ number: workspaces.nextOrderNumber })
    .from(workspaces)
    .where(eq(workspaces.id, ctx.workspaceId))
    .for("no key update");
  return workspace.number;
}

/** Saves one draft under a number from `lockOrderNumber`. */
export async function insertDraft(
  tx: Tx,
  ctx: Ctx,
  number: number,
  requestId: string,
  input: OrderInput,
): Promise<string> {
  const items = await prepareItems(tx, ctx, input);
  await tx
    .update(workspaces)
    .set({ nextOrderNumber: number + 1 })
    .where(eq(workspaces.id, ctx.workspaceId));
  const [order] = await tx
    .insert(purchaseOrders)
    .values({ ...orderFields(input), workspaceId: ctx.workspaceId, number, requestId })
    .returning({ id: purchaseOrders.id });
  await tx.insert(purchaseOrderItems).values(items.map((item) => ({ ...item, orderId: order.id })));
  await logOrderEvent(tx, ctx, order.id, "created");
  return order.id;
}

const mine = (ctx: Ctx, id: string) =>
  and(eq(purchaseOrders.workspaceId, ctx.workspaceId), eq(purchaseOrders.id, id));

/** Locks an order and checks that it is still the version the user was looking at. */
async function lockOrder(tx: Tx, ctx: Ctx, id: string, version: number) {
  const [order] = await tx.select().from(purchaseOrders).where(mine(ctx, id)).for("update");
  if (!order) throw notFound("order");
  if (order.version !== version) {
    throw new AppError("conflict", "Someone changed this order in the meantime. Reload the page to see the latest version.");
  }
  return order;
}

export async function updateOrder(
  db: Database,
  ctx: Ctx,
  id: string,
  version: number,
  input: OrderInput,
): Promise<void> {
  requirePermission(ctx, "orders.manage");
  await db.transaction(async (tx) => {
    const order = await lockOrder(tx, ctx, id, version);
    if (order.status !== "draft") throw new AppError("conflict", "Only a draft can be changed.");
    const items = await prepareItems(tx, ctx, input);
    await tx.delete(purchaseOrderItems).where(eq(purchaseOrderItems.orderId, id));
    await tx.insert(purchaseOrderItems).values(items.map((item) => ({ ...item, orderId: id })));
    await tx
      .update(purchaseOrders)
      .set({ ...orderFields(input), version: version + 1 })
      .where(mine(ctx, id));
    await logOrderEvent(tx, ctx, id, "edited");
  });
}

/** Approve, send or cancel. The received statuses are set by receiving goods, never by hand. */
export async function changeOrderStatus(
  db: Database,
  ctx: Ctx,
  id: string,
  version: number,
  status: "approved" | "sent" | "cancelled",
): Promise<void> {
  requirePermission(ctx, "orders.manage");
  await db.transaction(async (tx) => {
    const order = await lockOrder(tx, ctx, id, version);
    if (!canMoveTo(order.status, status)) {
      throw new AppError(
        "conflict",
        `This order is ${orderStatusLabels[order.status].toLowerCase()}, so it can't be ${orderStatusLabels[status].toLowerCase()} now.`,
      );
    }
    const changes: Partial<typeof purchaseOrders.$inferInsert> = { status, version: version + 1 };
    if (status === "sent") {
      changes.sentAt = new Date();
      if (!order.expectedOn) {
        const [supplier] = await tx
          .select({ days: suppliers.leadTimeDays })
          .from(suppliers)
          .where(and(eq(suppliers.workspaceId, ctx.workspaceId), eq(suppliers.id, order.supplierId)));
        if (supplier?.days != null) changes.expectedOn = dayFromNow(supplier.days);
      }
    }
    await tx.update(purchaseOrders).set(changes).where(mine(ctx, id));
    await logOrderEvent(tx, ctx, id, status);
  });
}
