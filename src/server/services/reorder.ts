import { randomUUID } from "node:crypto";
import { and, asc, count, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import type { Database } from "@/db";
import { products, purchaseOrderItems, purchaseOrders, supplierProducts, suppliers } from "@/db/schema";
import { openStatuses } from "@/lib/orders";
import { can } from "@/lib/permissions";
import { suggestQuantity } from "@/lib/reorder";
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

/** Everything that runs low, with what is on order, what to order and where. Emptiest first. */
export async function listLowStock(db: Database, ctx: Ctx) {
  requirePermission(ctx, "stock.view");
  const rows = await db
    .select()
    .from(products)
    .where(lowProducts(ctx))
    .orderBy(
      sql`${products.totalQuantity}::numeric / greatest(${products.reorderLevel}, 1)`,
      desc(products.reorderLevel),
      products.name,
    );
  if (rows.length === 0) return [];
  const ids = rows.map((row) => row.id);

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
        inArray(purchaseOrderItems.productId, ids),
        inArray(purchaseOrders.status, [...openStatuses]),
      ),
    )
    .groupBy(purchaseOrderItems.productId);

  // The supplier marked "reorder here", or else the cheapest one.
  const sources = can(ctx.role, "suppliers.manage")
    ? await db
        .selectDistinctOn([supplierProducts.productId], {
          productId: supplierProducts.productId,
          id: suppliers.id,
          name: suppliers.name,
          costMinor: supplierProducts.costMinor,
        })
        .from(supplierProducts)
        .innerJoin(suppliers, eq(suppliers.id, supplierProducts.supplierId))
        .where(
          and(
            eq(supplierProducts.workspaceId, ctx.workspaceId),
            inArray(supplierProducts.productId, ids),
            isNull(suppliers.archivedAt),
          ),
        )
        .orderBy(
          supplierProducts.productId,
          desc(supplierProducts.preferred),
          asc(supplierProducts.costMinor),
          asc(suppliers.id),
        )
    : [];

  return rows.map((row) => {
    const onOrder = incoming.find((item) => item.productId === row.id)?.quantity ?? 0;
    const source = sources.find((item) => item.productId === row.id);
    return {
      id: row.id,
      name: row.name,
      sku: row.sku,
      imageUrl: row.imageUrl,
      totalQuantity: row.totalQuantity,
      reorderLevel: row.reorderLevel,
      onOrder,
      suggested: Math.min(MAX_QUANTITY, suggestQuantity({ ...row, onOrder })),
      supplier: source ? { id: source.id, name: source.name, costMinor: source.costMinor } : null,
    };
  });
}

export type LowStockProduct = Awaited<ReturnType<typeof listLowStock>>[number];

/** Creates one draft per supplier for everything that runs low and isn't on order yet. */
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
      throw new AppError("conflict", "There is nothing to order. Everything that runs low is already on an order.");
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
