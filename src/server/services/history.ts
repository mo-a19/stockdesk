import { and, count, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { Database } from "@/db";
import { locations, type MovementType, products, stockMovements, transferItems, transfers } from "@/db/schema";
import { type Ctx, requirePermission } from "../context";
import { needsReorder } from "./products";

export const HISTORY_PAGE_SIZE = 30;

export type HistoryFilters = {
  productId?: string;
  locationId?: string;
  type?: MovementType;
  page?: number;
  pageSize?: number;
};

export async function listMovements(db: Database, ctx: Ctx, filters: HistoryFilters = {}) {
  requirePermission(ctx, "stock.view");
  const pageSize = filters.pageSize ?? HISTORY_PAGE_SIZE;
  const where = and(
    eq(stockMovements.workspaceId, ctx.workspaceId),
    filters.productId ? eq(stockMovements.productId, filters.productId) : undefined,
    filters.locationId ? eq(stockMovements.locationId, filters.locationId) : undefined,
    filters.type ? eq(stockMovements.type, filters.type) : undefined,
  );
  const [{ total }] = await db.select({ total: count() }).from(stockMovements).where(where);
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(1, filters.page ?? 1), pages);
  const rows = await db
    .select({
      id: stockMovements.id,
      createdAt: stockMovements.createdAt,
      type: stockMovements.type,
      reason: stockMovements.reason,
      note: stockMovements.note,
      userName: stockMovements.userName,
      before: stockMovements.quantityBefore,
      change: stockMovements.quantityChange,
      after: stockMovements.quantityAfter,
      productId: products.id,
      productName: products.name,
      sku: products.sku,
      locationName: locations.name,
    })
    .from(stockMovements)
    .innerJoin(products, eq(products.id, stockMovements.productId))
    .innerJoin(locations, eq(locations.id, stockMovements.locationId))
    .where(where)
    .orderBy(desc(stockMovements.createdAt), desc(stockMovements.sequence))
    .limit(pageSize)
    .offset((page - 1) * pageSize);
  return { rows, total, page, pages };
}

export type Movement = Awaited<ReturnType<typeof listMovements>>["rows"][number];

const TRANSFER_PAGE_SIZE = 20;

export async function listTransfers(db: Database, ctx: Ctx, requestedPage = 1) {
  requirePermission(ctx, "stock.view");
  const own = eq(transfers.workspaceId, ctx.workspaceId);
  const [{ total }] = await db.select({ total: count() }).from(transfers).where(own);
  const pages = Math.max(1, Math.ceil(total / TRANSFER_PAGE_SIZE));
  const page = Math.min(Math.max(1, requestedPage), pages);
  const from = alias(locations, "from_location");
  const to = alias(locations, "to_location");
  const rows = await db
    .select({
      id: transfers.id,
      createdAt: transfers.createdAt,
      note: transfers.note,
      userName: transfers.userName,
      from: from.name,
      to: to.name,
    })
    .from(transfers)
    .innerJoin(from, eq(from.id, transfers.fromLocationId))
    .innerJoin(to, eq(to.id, transfers.toLocationId))
    .where(own)
    .orderBy(desc(transfers.createdAt), desc(transfers.id))
    .limit(TRANSFER_PAGE_SIZE)
    .offset((page - 1) * TRANSFER_PAGE_SIZE);

  const items = rows.length
    ? await db
        .select({
          transferId: transferItems.transferId,
          productId: products.id,
          name: products.name,
          quantity: transferItems.quantity,
        })
        .from(transferItems)
        .innerJoin(products, eq(products.id, transferItems.productId))
        .where(
          and(
            eq(transferItems.workspaceId, ctx.workspaceId),
            inArray(
              transferItems.transferId,
              rows.map((row) => row.id),
            ),
          ),
        )
        .orderBy(products.name)
    : [];
  return {
    rows: rows.map((row) => ({ ...row, items: items.filter((item) => item.transferId === row.id) })),
    total,
    page,
    pages,
  };
}

export async function getDashboard(db: Database, ctx: Ctx) {
  requirePermission(ctx, "stock.view");
  const active = and(eq(products.workspaceId, ctx.workspaceId), isNull(products.archivedAt));
  const [totals] = await db
    .select({
      value: sql<string>`coalesce(sum(${products.stockValueMinor}), 0)`.mapWith(BigInt),
      units: sql<string>`coalesce(sum(${products.totalQuantity}), 0)`.mapWith(Number),
      products: count(),
      low: sql<number>`count(*) filter (where ${needsReorder})`.mapWith(Number),
    })
    .from(products)
    .where(active);
  const low = await db
    .select()
    .from(products)
    .where(and(active, needsReorder))
    .orderBy(
      sql`${products.totalQuantity}::numeric / greatest(${products.reorderLevel}, 1)`,
      desc(products.reorderLevel),
      products.name,
    )
    .limit(8);
  const categories = await db
    .select({
      name: products.category,
      value: sql<string>`sum(${products.stockValueMinor})`.mapWith(BigInt),
    })
    .from(products)
    .where(active)
    .groupBy(products.category)
    .having(sql`sum(${products.stockValueMinor}) > 0`)
    .orderBy(desc(sql`sum(${products.stockValueMinor})`))
    .limit(6);
  const recent = await listMovements(db, ctx, { pageSize: 8 });
  return { totals, low, categories, recent: recent.rows };
}
