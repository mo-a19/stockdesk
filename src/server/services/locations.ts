import { and, asc, count, eq, gt, isNull, sql } from "drizzle-orm";
import type { Database } from "@/db";
import { type Location, locations, products, stockLevels } from "@/db/schema";
import type { LocationInput } from "@/lib/validation/products";
import { type Ctx, requirePermission } from "../context";
import { AppError, isUniqueViolation, notFound } from "../errors";
import { openOrderNumbers, openOrdersMessage } from "./open-orders";

/** All locations with how much they hold. Locations in use come first. */
export async function listLocations(db: Database, ctx: Ctx) {
  requirePermission(ctx, "stock.view");
  return db
    .select({
      id: locations.id,
      name: locations.name,
      address: locations.address,
      archivedAt: locations.archivedAt,
      productCount: sql<number>`count(*) filter (where ${stockLevels.quantity} > 0)`.mapWith(Number),
      units: sql<number>`coalesce(sum(${stockLevels.quantity}), 0)`.mapWith(Number),
    })
    .from(locations)
    .leftJoin(
      stockLevels,
      and(eq(stockLevels.workspaceId, locations.workspaceId), eq(stockLevels.locationId, locations.id)),
    )
    .where(eq(locations.workspaceId, ctx.workspaceId))
    .groupBy(locations.id)
    .orderBy(sql`${locations.archivedAt} is not null`, asc(sql`lower(${locations.name})`));
}

export async function getLocation(db: Database, ctx: Ctx, id: string): Promise<Location> {
  requirePermission(ctx, "stock.view");
  const [location] = await db
    .select()
    .from(locations)
    .where(and(eq(locations.workspaceId, ctx.workspaceId), eq(locations.id, id)));
  if (!location) throw notFound("location");
  return location;
}

export async function listStockAtLocation(db: Database, ctx: Ctx, locationId: string) {
  requirePermission(ctx, "stock.view");
  return db
    .select({
      id: products.id,
      name: products.name,
      sku: products.sku,
      imageUrl: products.imageUrl,
      category: products.category,
      quantity: stockLevels.quantity,
    })
    .from(stockLevels)
    .innerJoin(
      products,
      and(eq(products.workspaceId, stockLevels.workspaceId), eq(products.id, stockLevels.productId)),
    )
    .where(
      and(
        eq(stockLevels.workspaceId, ctx.workspaceId),
        eq(stockLevels.locationId, locationId),
        gt(stockLevels.quantity, 0),
      ),
    )
    .orderBy(asc(sql`lower(${products.name})`));
}

const duplicateName = () =>
  new AppError("conflict", "Please check the highlighted fields.", {
    name: "Another location already has this name.",
  });

export async function createLocation(db: Database, ctx: Ctx, input: LocationInput): Promise<string> {
  requirePermission(ctx, "locations.manage");
  try {
    const [row] = await db
      .insert(locations)
      .values({ ...input, workspaceId: ctx.workspaceId })
      .returning({ id: locations.id });
    return row.id;
  } catch (error) {
    if (isUniqueViolation(error)) throw duplicateName();
    throw error;
  }
}

export async function updateLocation(db: Database, ctx: Ctx, id: string, input: LocationInput): Promise<void> {
  requirePermission(ctx, "locations.manage");
  try {
    const rows = await db
      .update(locations)
      .set(input)
      .where(and(eq(locations.workspaceId, ctx.workspaceId), eq(locations.id, id)))
      .returning({ id: locations.id });
    if (rows.length === 0) throw notFound("location");
  } catch (error) {
    if (isUniqueViolation(error)) throw duplicateName();
    throw error;
  }
}

/** Hides a location. Only possible when it is empty and another one is still in use. */
export async function setLocationArchived(db: Database, ctx: Ctx, id: string, archived: boolean): Promise<void> {
  requirePermission(ctx, "locations.manage");
  await db.transaction(async (tx) => {
    // Lock every location of the company, so two people can't archive the last two at once.
    const all = await tx
      .select()
      .from(locations)
      .where(eq(locations.workspaceId, ctx.workspaceId))
      .orderBy(locations.id)
      .for("update");
    const location = all.find((row) => row.id === id);
    if (!location) throw notFound("location");

    if (archived) {
      const [{ stocked }] = await tx
        .select({ stocked: count() })
        .from(stockLevels)
        .where(
          and(
            eq(stockLevels.workspaceId, ctx.workspaceId),
            eq(stockLevels.locationId, id),
            gt(stockLevels.quantity, 0),
          ),
        );
      if (stocked > 0) {
        throw new AppError("conflict", "This location still has stock. Transfer or remove it first.");
      }
      if (!all.some((row) => row.id !== id && !row.archivedAt)) {
        throw new AppError("conflict", "You need at least one location in use.");
      }
      const open = await openOrderNumbers(tx, ctx, { locationId: id });
      if (open.length > 0) throw new AppError("conflict", openOrdersMessage("This location is", open));
    }
    await tx
      .update(locations)
      .set({ archivedAt: archived ? new Date() : null })
      .where(and(eq(locations.workspaceId, ctx.workspaceId), eq(locations.id, id)));
  });
}

export async function listActiveLocations(db: Database, ctx: Ctx) {
  requirePermission(ctx, "stock.view");
  return db
    .select({ id: locations.id, name: locations.name })
    .from(locations)
    .where(and(eq(locations.workspaceId, ctx.workspaceId), isNull(locations.archivedAt)))
    .orderBy(asc(sql`lower(${locations.name})`));
}
