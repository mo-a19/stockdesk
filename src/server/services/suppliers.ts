import { and, asc, count, desc, eq, ilike, inArray, isNotNull, isNull, ne, or, sql } from "drizzle-orm";
import type { Database } from "@/db";
import {
  products,
  purchaseOrders,
  type Supplier,
  supplierContacts,
  supplierProducts,
  suppliers,
} from "@/db/schema";
import { openStatuses } from "@/lib/orders";
import type { ContactInput, SupplierInput, SupplierProductInput } from "@/lib/validation/orders";
import { type Ctx, requirePermission } from "../context";
import { AppError, isUniqueViolation, notFound } from "../errors";
import { openOrderNumbers, openOrdersMessage } from "./open-orders";

export async function listSuppliers(db: Database, ctx: Ctx, filters: { q?: string; status?: "archived" } = {}) {
  requirePermission(ctx, "suppliers.manage");
  const search = filters.q?.trim() && `%${filters.q.trim().replace(/[\\%_]/g, "\\$&")}%`;
  const productCounts = db
    .select({ supplierId: supplierProducts.supplierId, total: count().as("product_total") })
    .from(supplierProducts)
    .where(eq(supplierProducts.workspaceId, ctx.workspaceId))
    .groupBy(supplierProducts.supplierId)
    .as("product_counts");
  const orderCounts = db
    .select({ supplierId: purchaseOrders.supplierId, total: count().as("order_total") })
    .from(purchaseOrders)
    .where(and(eq(purchaseOrders.workspaceId, ctx.workspaceId), inArray(purchaseOrders.status, [...openStatuses])))
    .groupBy(purchaseOrders.supplierId)
    .as("order_counts");
  return db
    .select({
      id: suppliers.id,
      name: suppliers.name,
      email: suppliers.email,
      phone: suppliers.phone,
      leadTimeDays: suppliers.leadTimeDays,
      productCount: sql<number>`coalesce(${productCounts.total}, 0)`.mapWith(Number),
      openOrders: sql<number>`coalesce(${orderCounts.total}, 0)`.mapWith(Number),
    })
    .from(suppliers)
    .leftJoin(productCounts, eq(productCounts.supplierId, suppliers.id))
    .leftJoin(orderCounts, eq(orderCounts.supplierId, suppliers.id))
    .where(
      and(
        eq(suppliers.workspaceId, ctx.workspaceId),
        filters.status === "archived" ? isNotNull(suppliers.archivedAt) : isNull(suppliers.archivedAt),
        search ? or(ilike(suppliers.name, search), ilike(suppliers.email, search)) : undefined,
      ),
    )
    .orderBy(asc(sql`lower(${suppliers.name})`));
}

export async function getSupplier(db: Database, ctx: Ctx, id: string): Promise<Supplier> {
  requirePermission(ctx, "suppliers.manage");
  const [supplier] = await db
    .select()
    .from(suppliers)
    .where(and(eq(suppliers.workspaceId, ctx.workspaceId), eq(suppliers.id, id)));
  if (!supplier) throw notFound("supplier");
  return supplier;
}

const duplicateName = () =>
  new AppError("conflict", "Please check the highlighted fields.", {
    name: "Another supplier already has this name.",
  });

export async function createSupplier(db: Database, ctx: Ctx, input: SupplierInput): Promise<string> {
  requirePermission(ctx, "suppliers.manage");
  try {
    const [row] = await db
      .insert(suppliers)
      .values({ ...input, workspaceId: ctx.workspaceId })
      .returning({ id: suppliers.id });
    return row.id;
  } catch (error) {
    if (isUniqueViolation(error)) throw duplicateName();
    throw error;
  }
}

export async function updateSupplier(db: Database, ctx: Ctx, id: string, input: SupplierInput): Promise<void> {
  requirePermission(ctx, "suppliers.manage");
  try {
    const rows = await db
      .update(suppliers)
      .set(input)
      .where(and(eq(suppliers.workspaceId, ctx.workspaceId), eq(suppliers.id, id)))
      .returning({ id: suppliers.id });
    if (rows.length === 0) throw notFound("supplier");
  } catch (error) {
    if (isUniqueViolation(error)) throw duplicateName();
    throw error;
  }
}

export async function setSupplierArchived(db: Database, ctx: Ctx, id: string, archived: boolean): Promise<void> {
  requirePermission(ctx, "suppliers.manage");
  await db.transaction(async (tx) => {
    const mine = and(eq(suppliers.workspaceId, ctx.workspaceId), eq(suppliers.id, id));
    const [supplier] = await tx.select().from(suppliers).where(mine).for("update");
    if (!supplier) throw notFound("supplier");
    if (archived) {
      const open = await openOrderNumbers(tx, ctx, { supplierId: id });
      if (open.length > 0) throw new AppError("conflict", openOrdersMessage("This supplier is", open));
    }
    await tx
      .update(suppliers)
      .set({ archivedAt: archived ? new Date() : null })
      .where(mine);
  });
}

/* Contacts */

export async function listContacts(db: Database, ctx: Ctx, supplierId: string) {
  requirePermission(ctx, "suppliers.manage");
  return db
    .select()
    .from(supplierContacts)
    .where(and(eq(supplierContacts.workspaceId, ctx.workspaceId), eq(supplierContacts.supplierId, supplierId)))
    .orderBy(asc(supplierContacts.createdAt), asc(supplierContacts.id));
}

export async function saveContact(
  db: Database,
  ctx: Ctx,
  supplierId: string,
  contactId: string | null,
  input: ContactInput,
): Promise<void> {
  await getSupplier(db, ctx, supplierId);
  if (contactId === null) {
    await db.insert(supplierContacts).values({ ...input, workspaceId: ctx.workspaceId, supplierId });
    return;
  }
  const rows = await db
    .update(supplierContacts)
    .set(input)
    .where(contactWhere(ctx, supplierId, contactId))
    .returning({ id: supplierContacts.id });
  if (rows.length === 0) throw notFound("contact");
}

export async function deleteContact(db: Database, ctx: Ctx, supplierId: string, contactId: string): Promise<void> {
  requirePermission(ctx, "suppliers.manage");
  const rows = await db
    .delete(supplierContacts)
    .where(contactWhere(ctx, supplierId, contactId))
    .returning({ id: supplierContacts.id });
  if (rows.length === 0) throw notFound("contact");
}

const contactWhere = (ctx: Ctx, supplierId: string, contactId: string) =>
  and(
    eq(supplierContacts.workspaceId, ctx.workspaceId),
    eq(supplierContacts.supplierId, supplierId),
    eq(supplierContacts.id, contactId),
  );

/* Products supplied */

export async function listSupplierProducts(db: Database, ctx: Ctx, supplierId: string) {
  requirePermission(ctx, "suppliers.manage");
  return db
    .select({
      productId: products.id,
      name: products.name,
      sku: products.sku,
      imageUrl: products.imageUrl,
      archivedAt: products.archivedAt,
      totalQuantity: products.totalQuantity,
      reorderLevel: products.reorderLevel,
      supplierSku: supplierProducts.supplierSku,
      costMinor: supplierProducts.costMinor,
      preferred: supplierProducts.preferred,
    })
    .from(supplierProducts)
    .innerJoin(
      products,
      and(eq(products.workspaceId, supplierProducts.workspaceId), eq(products.id, supplierProducts.productId)),
    )
    .where(and(eq(supplierProducts.workspaceId, ctx.workspaceId), eq(supplierProducts.supplierId, supplierId)))
    .orderBy(asc(sql`lower(${products.name})`), asc(products.id));
}

/** The suppliers that sell one product. The preferred one comes first. */
export async function listProductSuppliers(db: Database, ctx: Ctx, productId: string) {
  requirePermission(ctx, "suppliers.manage");
  return db
    .select({
      supplierId: suppliers.id,
      name: suppliers.name,
      supplierSku: supplierProducts.supplierSku,
      costMinor: supplierProducts.costMinor,
      preferred: supplierProducts.preferred,
    })
    .from(supplierProducts)
    .innerJoin(
      suppliers,
      and(eq(suppliers.workspaceId, supplierProducts.workspaceId), eq(suppliers.id, supplierProducts.supplierId)),
    )
    .where(
      and(
        eq(supplierProducts.workspaceId, ctx.workspaceId),
        eq(supplierProducts.productId, productId),
        isNull(suppliers.archivedAt),
      ),
    )
    .orderBy(desc(supplierProducts.preferred), asc(supplierProducts.costMinor), asc(suppliers.id));
}

/** Every product that can go on an order. Also used to choose what a supplier sells. */
export async function listProductChoices(db: Database, ctx: Ctx) {
  requirePermission(ctx, "suppliers.manage");
  return db
    .select({ id: products.id, name: products.name, sku: products.sku, costMinor: products.costMinor })
    .from(products)
    .where(and(eq(products.workspaceId, ctx.workspaceId), isNull(products.archivedAt)))
    .orderBy(asc(sql`lower(${products.name})`), asc(products.id));
}

/** Adds a product to a supplier, or changes its code and price there. */
export async function saveSupplierProduct(
  db: Database,
  ctx: Ctx,
  supplierId: string,
  { productId, ...values }: SupplierProductInput,
): Promise<void> {
  await getSupplier(db, ctx, supplierId);
  await db.transaction(async (tx) => {
    // The lock makes sure two people can't both choose a preferred supplier for this product.
    const [product] = await tx
      .select({ id: products.id })
      .from(products)
      .where(and(eq(products.workspaceId, ctx.workspaceId), eq(products.id, productId)))
      .for("update");
    if (!product) throw notFound("product");

    const sameProduct = and(
      eq(supplierProducts.workspaceId, ctx.workspaceId),
      eq(supplierProducts.productId, productId),
    );
    const others = await tx
      .select({ preferred: supplierProducts.preferred })
      .from(supplierProducts)
      .where(and(sameProduct, ne(supplierProducts.supplierId, supplierId)));
    // The only supplier of a product is always the one to reorder from.
    const preferred = values.preferred || others.length === 0;
    if (preferred) await tx.update(supplierProducts).set({ preferred: false }).where(sameProduct);
    await tx
      .insert(supplierProducts)
      .values({ ...values, preferred, workspaceId: ctx.workspaceId, supplierId, productId })
      .onConflictDoUpdate({
        target: [supplierProducts.supplierId, supplierProducts.productId],
        set: { ...values, preferred },
      });
  });
}

export async function removeSupplierProduct(
  db: Database,
  ctx: Ctx,
  supplierId: string,
  productId: string,
): Promise<void> {
  requirePermission(ctx, "suppliers.manage");
  const rows = await db
    .delete(supplierProducts)
    .where(
      and(
        eq(supplierProducts.workspaceId, ctx.workspaceId),
        eq(supplierProducts.supplierId, supplierId),
        eq(supplierProducts.productId, productId),
      ),
    )
    .returning({ id: supplierProducts.productId });
  if (rows.length === 0) throw notFound("product");
}
