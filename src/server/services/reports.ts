import { and, asc, desc, eq, gte, inArray, isNull, lt, sql } from "drizzle-orm";
import type { Database } from "@/db";
import { products, purchaseOrders, receiptItems, receipts, stockMovements, suppliers } from "@/db/schema";
import { dayFromNow } from "@/lib/orders";
import { moverReasons, type Period, periods } from "@/lib/reports";
import { type Ctx, requirePermission } from "../context";

const total = (column: unknown) => sql<string>`coalesce(sum(${column}), 0)`.mapWith(BigInt);
const day = (column: unknown) => sql<string>`to_char(${column} at time zone 'UTC', 'YYYY-MM-DD')`;

/** All days of the period, oldest first. Days are counted in UTC. Today is the last one. */
function daysOf(period: Period, now: Date): string[] {
  const count = periods[period].weeks * 7;
  return Array.from({ length: count }, (_, i) => dayFromNow(i - count + 1, now));
}
const startOf = (days: string[]) => new Date(`${days[0]}T00:00:00Z`);

/** What the stock was worth at the end of each day. Starts at the first stock ever recorded. */
export async function getStockValueHistory(db: Database, ctx: Ctx, period: Period, now = new Date()) {
  requirePermission(ctx, "reports.view");
  const days = daysOf(period, now);
  const own = eq(stockMovements.workspaceId, ctx.workspaceId);
  const [before] = await db
    .select({ value: total(stockMovements.valueChangeMinor), changes: sql<number>`count(*)`.mapWith(Number) })
    .from(stockMovements)
    .where(and(own, lt(stockMovements.createdAt, startOf(days))));
  const movedOn = day(stockMovements.createdAt);
  const rows = await db
    .select({ day: movedOn, value: total(stockMovements.valueChangeMinor) })
    .from(stockMovements)
    .where(and(own, gte(stockMovements.createdAt, startOf(days))))
    .groupBy(movedOn);
  const changes = new Map(rows.map((row) => [row.day, row.value]));
  let value = before.value;
  const history = days.map((date) => ({ day: date, value: (value += changes.get(date) ?? 0n) }));
  return before.changes > 0 ? history : history.slice(Math.max(0, history.findIndex((row) => changes.has(row.day))));
}

export async function getStockValueByCategory(db: Database, ctx: Ctx) {
  requirePermission(ctx, "reports.view");
  return db
    .select({
      category: products.category,
      products: sql<number>`count(*)`.mapWith(Number),
      units: sql<string>`sum(${products.totalQuantity})`.mapWith(Number),
      value: total(products.stockValueMinor),
    })
    .from(products)
    .where(and(eq(products.workspaceId, ctx.workspaceId), isNull(products.archivedAt)))
    .groupBy(products.category)
    .orderBy(desc(sql`sum(${products.stockValueMinor})`), asc(products.category));
}

/** One line per product, for the CSV file. */
export async function getStockValueByProduct(db: Database, ctx: Ctx) {
  requirePermission(ctx, "reports.view");
  return db
    .select({
      sku: products.sku,
      name: products.name,
      category: products.category,
      units: products.totalQuantity,
      value: products.stockValueMinor,
    })
    .from(products)
    .where(and(eq(products.workspaceId, ctx.workspaceId), isNull(products.archivedAt)))
    .orderBy(desc(products.stockValueMinor), asc(products.name));
}

/** What was received in the period, at order cost plus shipping and duty. */
export async function getSpending(db: Database, ctx: Ctx, period: Period, now = new Date()) {
  requirePermission(ctx, "reports.view");
  const days = daysOf(period, now);
  const receivedOn = day(receipts.createdAt);
  const rows = await db
    .select({
      supplierId: suppliers.id,
      name: suppliers.name,
      day: receivedOn,
      deliveries: sql<number>`count(distinct ${receipts.id})`.mapWith(Number),
      goods: total(receiptItems.goodsMinor),
      shipping: total(receiptItems.shippingMinor),
      duty: total(receiptItems.dutyMinor),
    })
    .from(receipts)
    .innerJoin(receiptItems, eq(receiptItems.receiptId, receipts.id))
    .innerJoin(purchaseOrders, eq(purchaseOrders.id, receipts.orderId))
    .innerJoin(suppliers, eq(suppliers.id, purchaseOrders.supplierId))
    .where(and(eq(receipts.workspaceId, ctx.workspaceId), gte(receipts.createdAt, startOf(days))))
    .groupBy(suppliers.id, suppliers.name, receivedOn);

  const bySupplier = new Map<string, Spending>();
  const step = periods[period].bucketWeeks * 7;
  const buckets = Array.from({ length: days.length / step }, (_, i) => ({
    from: days[i * step],
    to: days[(i + 1) * step - 1],
    total: 0n,
  }));
  for (const row of rows) {
    const sum = bySupplier.get(row.supplierId) ?? {
      supplierId: row.supplierId,
      name: row.name,
      deliveries: 0,
      goods: 0n,
      shipping: 0n,
      duty: 0n,
      total: 0n,
    };
    const spent = row.goods + row.shipping + row.duty;
    sum.deliveries += row.deliveries;
    sum.goods += row.goods;
    sum.shipping += row.shipping;
    sum.duty += row.duty;
    sum.total += spent;
    bySupplier.set(row.supplierId, sum);
    const bucket = buckets.find(({ from, to }) => row.day >= from && row.day <= to);
    if (bucket) bucket.total += spent;
  }
  const list = [...bySupplier.values()].sort((a, b) =>
    a.total === b.total ? a.name.localeCompare(b.name) : a.total > b.total ? -1 : 1,
  );
  return { suppliers: list, buckets, total: list.reduce((sum, row) => sum + row.total, 0n) };
}

export type Spending = {
  supplierId: string;
  name: string;
  deliveries: number;
  goods: bigint;
  shipping: bigint;
  duty: bigint;
  total: bigint;
};

/**
 * How many units of every active product were sold or used in the period.
 * Damaged, lost, counted and moved stock doesn't count. Fastest first.
 */
export async function getMovers(db: Database, ctx: Ctx, period: Period, now = new Date()) {
  requirePermission(ctx, "reports.view");
  const moved = db
    .select({
      productId: stockMovements.productId,
      units: sql<string>`sum(-${stockMovements.quantityChange})`.as("units"),
      lastDay: sql<string>`max(${day(stockMovements.createdAt)})`.as("last_day"),
    })
    .from(stockMovements)
    .where(
      and(
        eq(stockMovements.workspaceId, ctx.workspaceId),
        eq(stockMovements.type, "out"),
        inArray(stockMovements.reason, [...moverReasons]),
        gte(stockMovements.createdAt, startOf(daysOf(period, now))),
      ),
    )
    .groupBy(stockMovements.productId)
    .as("moved");
  const units = sql<string>`coalesce(${moved.units}, 0)`;
  const rows = await db
    .select({
      id: products.id,
      sku: products.sku,
      name: products.name,
      stock: products.totalQuantity,
      value: products.stockValueMinor,
      units: units.mapWith(Number),
      lastDay: moved.lastDay,
    })
    .from(products)
    .leftJoin(moved, eq(moved.productId, products.id))
    .where(and(eq(products.workspaceId, ctx.workspaceId), isNull(products.archivedAt)))
    .orderBy(desc(units), asc(products.name));
  return rows.map((row) => ({ ...row, perWeek: row.units / periods[period].weeks }));
}

export type Mover = Awaited<ReturnType<typeof getMovers>>[number];
