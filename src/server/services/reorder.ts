import { randomUUID } from "node:crypto";
import { and, asc, count, desc, eq, gte, inArray, isNull, sql } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import type { Database } from "@/db";
import { products, purchaseOrderItems, purchaseOrders, stockMovements, supplierProducts, suppliers } from "@/db/schema";
import { dailyDemand, FORECAST_DAYS, forecast } from "@/lib/forecast";
import { dayFromNow, openStatuses } from "@/lib/orders";
import { can } from "@/lib/permissions";
import { suggestQuantity } from "@/lib/reorder";
import { moverReasons } from "@/lib/reports";
import { stockStatus } from "@/lib/stock";
import { MAX_ORDER_LINES, MAX_QUANTITY } from "@/lib/validation/orders";
import { type Ctx, requirePermission } from "../context";
import { AppError } from "../errors";
import { insertDraft, lockOrderNumber } from "./orders";
import { needsReorder } from "./products";

const lowProducts = (ctx: Ctx) =>
  and(eq(products.workspaceId, ctx.workspaceId), isNull(products.archivedAt), needsReorder);

/** For the number next to "Low stock" in the menu. */
export async function countLowStock(db: Database, ctx: Ctx): Promise<number> {
  requirePermission(ctx, "stock.view");
  const [row] = await db.select({ total: count() }).from(products).where(lowProducts(ctx));
  return row.total;
}

type ProductToWatch = Pick<
  typeof products.$inferSelect,
  "id" | "totalQuantity" | "reorderLevel" | "reorderQuantity"
>;

/** What is on order, where to buy it and when it runs out, for the given products of one company. */
async function addReorderFacts<T extends ProductToWatch>(db: Database, ctx: Ctx, rows: T[], now: Date) {
  // One product or nearly all of them, so there is no need for a long list of ids.
  const only = (column: AnyPgColumn) => (rows.length === 1 ? eq(column, rows[0].id) : undefined);

  // Drafts count too, otherwise the same products would be ordered twice.
  const incoming = await db
    .select({
      productId: purchaseOrderItems.productId,
      quantity: sql<string>`sum(${purchaseOrderItems.quantity} - ${purchaseOrderItems.receivedQuantity})`.mapWith(Number),
    })
    .from(purchaseOrderItems)
    .innerJoin(purchaseOrders, eq(purchaseOrders.id, purchaseOrderItems.orderId))
    .where(
      and(
        eq(purchaseOrderItems.workspaceId, ctx.workspaceId),
        only(purchaseOrderItems.productId),
        inArray(purchaseOrders.status, [...openStatuses]),
      ),
    )
    .groupBy(purchaseOrderItems.productId);

  // The supplier marked "reorder here", or else the cheapest one.
  const sources = await db
    .selectDistinctOn([supplierProducts.productId], {
      productId: supplierProducts.productId,
      id: suppliers.id,
      name: suppliers.name,
      leadTimeDays: suppliers.leadTimeDays,
      costMinor: supplierProducts.costMinor,
    })
    .from(supplierProducts)
    .innerJoin(suppliers, eq(suppliers.id, supplierProducts.supplierId))
    .where(
      and(
        eq(supplierProducts.workspaceId, ctx.workspaceId),
        only(supplierProducts.productId),
        isNull(suppliers.archivedAt),
      ),
    )
    .orderBy(
      supplierProducts.productId,
      desc(supplierProducts.preferred),
      asc(supplierProducts.costMinor),
      asc(suppliers.id),
    );

  const day = sql<string>`to_char(${stockMovements.createdAt} at time zone 'UTC', 'YYYY-MM-DD')`;
  const isDemand = and(eq(stockMovements.type, "out"), inArray(stockMovements.reason, [...moverReasons]));
  const own = and(eq(stockMovements.workspaceId, ctx.workspaceId), only(stockMovements.productId));
  const started = await db
    .select({ productId: stockMovements.productId, day: sql<string>`min(${day})` })
    .from(stockMovements)
    .where(own)
    .groupBy(stockMovements.productId);
  const moved = await db
    .select({
      productId: stockMovements.productId,
      day,
      out: sql<string>`coalesce(sum(-${stockMovements.quantityChange}) filter (where ${isDemand}), 0)`.mapWith(Number),
      change: sql<string>`sum(${stockMovements.quantityChange})`.mapWith(Number),
    })
    .from(stockMovements)
    .where(and(own, gte(stockMovements.createdAt, new Date(`${dayFromNow(1 - FORECAST_DAYS, now)}T00:00:00Z`))))
    .groupBy(stockMovements.productId, day);

  const onOrderOf = new Map(incoming.map((row) => [row.productId, row.quantity]));
  const sourceOf = new Map(sources.map((row) => [row.productId, row]));
  const sinceOf = new Map(started.map((row) => [row.productId, row.day]));
  const daysOf = Map.groupBy(moved, (row) => row.productId);
  const seesSuppliers = can(ctx.role, "suppliers.manage");

  return rows.map((row) => {
    const onOrder = onOrderOf.get(row.id) ?? 0;
    const source = sourceOf.get(row.id);
    const since = sinceOf.get(row.id);
    const perDay = since ? dailyDemand({ stock: row.totalQuantity, since, days: daysOf.get(row.id) ?? [] }, now) : null;
    return {
      ...row,
      onOrder,
      forecast:
        perDay === null
          ? null
          : forecast({ ...row, perDay, stock: row.totalQuantity, onOrder, leadTimeDays: source?.leadTimeDays ?? null }, now),
      supplier: source && seesSuppliers ? source : null,
    };
  });
}

/** When one product runs out and what to order, for its own page. */
export async function getReorderFacts(db: Database, ctx: Ctx, product: ProductToWatch, now = new Date()) {
  requirePermission(ctx, "stock.view");
  const [facts] = await addReorderFacts(db, ctx, [product], now);
  return facts;
}

/**
 * Everything at its reorder level, emptiest first. Then what still looks fine, but would
 * run out before a new delivery could arrive. With what is on order, what to order and where.
 */
export async function listLowStock(db: Database, ctx: Ctx, now = new Date()) {
  requirePermission(ctx, "stock.view");
  const rows = await db
    .select({
      id: products.id,
      name: products.name,
      sku: products.sku,
      totalQuantity: products.totalQuantity,
      reorderLevel: products.reorderLevel,
      reorderQuantity: products.reorderQuantity,
    })
    .from(products)
    .where(and(eq(products.workspaceId, ctx.workspaceId), isNull(products.archivedAt)))
    .orderBy(
      sql`${products.totalQuantity}::numeric / greatest(${products.reorderLevel}, 1)`,
      desc(products.reorderLevel),
      products.name,
    );
  if (rows.length === 0) return [];
  const all = (await addReorderFacts(db, ctx, rows, now)).map((row) => {
    const low = stockStatus(row.totalQuantity, row.reorderLevel) !== "ok";
    const due = row.forecast?.due ? row.forecast.quantity : 0;
    return { ...row, low, suggested: Math.min(MAX_QUANTITY, Math.max(due, low ? suggestQuantity(row) : 0)) };
  });
  const soon = all.filter((row) => !row.low && row.suggested > 0);
  soon.sort((a, b) => (a.forecast?.daysLeft ?? 0) - (b.forecast?.daysLeft ?? 0));
  return [...all.filter((row) => row.low), ...soon];
}

export type LowStockProduct = Awaited<ReturnType<typeof listLowStock>>[number];

/** Creates one draft per supplier for everything that runs low or runs out soon, and isn't on order yet. */
export async function createLowStockDrafts(db: Database, ctx: Ctx, locationId: string): Promise<number> {
  requirePermission(ctx, "orders.manage");
  return db.transaction(async (tx) => {
    // Waits for a second click or a colleague. Their drafts then count as "on order" here.
    let number = await lockOrderNumber(tx, ctx);
    const groups = new Map<string, LowStockProduct[]>();
    for (const product of await listLowStock(tx, ctx)) {
      if (!product.supplier || product.suggested <= 0) continue;
      groups.set(product.supplier.id, [...(groups.get(product.supplier.id) ?? []), product]);
    }
    if (groups.size === 0) {
      throw new AppError("conflict", "There is nothing to order. Everything that is running out is already on an order.");
    }
    const first = number;
    // A fixed order of suppliers, so two transactions can't wait for each other forever.
    for (const [supplierId, rows] of [...groups].sort(([a], [b]) => (a < b ? -1 : 1))) {
      for (let i = 0; i < rows.length; i += MAX_ORDER_LINES) {
        await insertDraft(tx, ctx, number, randomUUID(), {
          supplierId,
          locationId,
          expectedOn: null,
          notes: "",
          items: rows.slice(i, i + MAX_ORDER_LINES).map((product) => ({
            productId: product.id,
            quantity: product.suggested,
            unitCostMinor: product.supplier?.costMinor ?? 0n,
          })),
        });
        number++;
      }
    }
    return number - first;
  });
}
