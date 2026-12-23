import { and, asc, count, desc, eq, ilike, isNotNull, isNull, ne, or, type SQL, sql } from "drizzle-orm";
import type { Database } from "@/db";
import { locations, type Product, products, stockLevels } from "@/db/schema";
import type { ProductInput } from "@/lib/validation/products";
import { type Ctx, requirePermission } from "../context";
import { AppError, isUniqueViolation, notFound } from "../errors";
import { openOrderNumbers, openOrdersMessage } from "./open-orders";

export const PAGE_SIZE = 25;

export type ProductFilters = {
  q?: string;
  category?: string;
  stock?: "low" | "out";
  status?: "active" | "archived";
  sort?: "name" | "sku" | "stock" | "value";
  page?: number;
};

/** Below or at the reorder level, or completely out of stock. */
export const needsReorder = sql<boolean>`(${products.totalQuantity} = 0 or (${products.reorderLevel} > 0 and ${products.totalQuantity} <= ${products.reorderLevel}))`;

function productWhere(ctx: Ctx, filters: ProductFilters): SQL | undefined {
  const search = filters.q?.trim() && `%${filters.q.trim().replace(/[\\%_]/g, "\\$&")}%`;
  return and(
    eq(products.workspaceId, ctx.workspaceId),
    filters.status === "archived" ? isNotNull(products.archivedAt) : isNull(products.archivedAt),
    search ? or(ilike(products.name, search), ilike(products.sku, search)) : undefined,
    filters.category ? eq(products.category, filters.category) : undefined,
    filters.stock === "low" ? needsReorder : undefined,
    filters.stock === "out" ? eq(products.totalQuantity, 0) : undefined,
  );
}

const sortOrder = {
  name: [asc(sql`lower(${products.name})`), asc(products.id)],
  sku: [asc(sql`lower(${products.sku})`), asc(products.id)],
  stock: [asc(products.totalQuantity), asc(products.id)],
  value: [desc(products.stockValueMinor), asc(products.id)],
};

export async function listProducts(db: Database, ctx: Ctx, filters: ProductFilters) {
  requirePermission(ctx, "stock.view");
  const where = productWhere(ctx, filters);
  const [{ total }] = await db.select({ total: count() }).from(products).where(where);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(Math.max(1, filters.page ?? 1), pages);
  const rows = await db
    .select()
    .from(products)
    .where(where)
    .orderBy(...sortOrder[filters.sort ?? "name"])
    .limit(PAGE_SIZE)
    .offset((page - 1) * PAGE_SIZE);
  return { rows, total, page, pages };
}

export async function listProductsForExport(db: Database, ctx: Ctx, filters: ProductFilters): Promise<Product[]> {
  requirePermission(ctx, "stock.view");
  return db.select().from(products).where(productWhere(ctx, filters)).orderBy(...sortOrder.sku);
}

export async function listCategories(db: Database, ctx: Ctx): Promise<string[]> {
  const rows = await db
    .selectDistinct({ category: products.category })
    .from(products)
    .where(and(eq(products.workspaceId, ctx.workspaceId), ne(products.category, "")))
    .orderBy(products.category);
  return rows.map((row) => row.category);
}

export async function getProduct(db: Database, ctx: Ctx, id: string): Promise<Product> {
  requirePermission(ctx, "stock.view");
  const [product] = await db
    .select()
    .from(products)
    .where(and(eq(products.workspaceId, ctx.workspaceId), eq(products.id, id)));
  if (!product) throw notFound("product");
  return product;
}

/** Quantity of one product at every location that is in use. */
export async function getStockByLocation(db: Database, ctx: Ctx, productId: string) {
  requirePermission(ctx, "stock.view");
  return db
    .select({
      id: locations.id,
      name: locations.name,
      quantity: sql<number>`coalesce(${stockLevels.quantity}, 0)`.mapWith(Number),
    })
    .from(locations)
    .leftJoin(
      stockLevels,
      and(
        eq(stockLevels.workspaceId, locations.workspaceId),
        eq(stockLevels.locationId, locations.id),
        eq(stockLevels.productId, productId),
      ),
    )
    .where(and(eq(locations.workspaceId, ctx.workspaceId), isNull(locations.archivedAt)))
    .orderBy(asc(sql`lower(${locations.name})`));
}

const duplicateSku = () =>
  new AppError("conflict", "Please check the highlighted fields.", {
    sku: "Another product already uses this SKU.",
  });

export async function createProduct(db: Database, ctx: Ctx, input: ProductInput): Promise<string> {
  requirePermission(ctx, "products.manage");
  try {
    const [row] = await db
      .insert(products)
      .values({ ...input, workspaceId: ctx.workspaceId })
      .returning({ id: products.id });
    return row.id;
  } catch (error) {
    if (isUniqueViolation(error)) throw duplicateSku();
    throw error;
  }
}

export async function updateProduct(db: Database, ctx: Ctx, id: string, input: ProductInput): Promise<void> {
  requirePermission(ctx, "products.manage");
  try {
    const rows = await db
      .update(products)
      .set(input)
      .where(and(eq(products.workspaceId, ctx.workspaceId), eq(products.id, id)))
      .returning({ id: products.id });
    if (rows.length === 0) throw notFound("product");
  } catch (error) {
    if (isUniqueViolation(error)) throw duplicateSku();
    throw error;
  }
}

/** Hides a product but keeps its history. Only possible when no stock is left. */
export async function setProductArchived(db: Database, ctx: Ctx, id: string, archived: boolean): Promise<void> {
  requirePermission(ctx, "products.manage");
  await db.transaction(async (tx) => {
    const [product] = await tx
      .select()
      .from(products)
      .where(and(eq(products.workspaceId, ctx.workspaceId), eq(products.id, id)))
      .for("update");
    if (!product) throw notFound("product");
    if (archived && product.totalQuantity > 0) {
      throw new AppError(
        "conflict",
        `You still have ${product.totalQuantity} in stock. Remove the stock first, then archive the product.`,
      );
    }
    if (archived) {
      const open = await openOrderNumbers(tx, ctx, { productId: id });
      if (open.length > 0) throw new AppError("conflict", openOrdersMessage("This product is", open));
    }
    await tx
      .update(products)
      .set({ archivedAt: archived ? new Date() : null })
      .where(and(eq(products.workspaceId, ctx.workspaceId), eq(products.id, id)));
  });
}
