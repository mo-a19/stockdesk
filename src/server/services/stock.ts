import { and, eq, inArray } from "drizzle-orm";
import type { Database } from "@/db";
import {
  locations,
  type MovementType,
  products,
  stockLevels,
  stockMovements,
  transferItems,
  transfers,
} from "@/db/schema";
import { divideRounded } from "@/lib/money";
import type { AdjustmentInput, TransferInput } from "@/lib/validation/stock";
import { type Ctx, requirePermission } from "../context";
import { AppError, isUniqueViolation, notFound } from "../errors";

const MAX_QUANTITY = 1_000_000_000;

type StockChange = {
  productId: string;
  locationId: string;
  /** A change such as +5 or -2, or the exact quantity that was counted. */
  quantity: { change: number } | { counted: number };
  type: MovementType;
  reason: string;
  note?: string;
  /** Total cost of incoming stock. Without it, the current average cost is used. */
  incomingValueMinor?: bigint;
  transferId?: string;
  receiptId?: string;
  requestId?: string;
};

/**
 * The only place in the app that changes stock.
 *
 * Must run inside a transaction. The product row is locked first, so two people
 * changing the same product wait for each other and neither update is lost. The
 * new quantity, stock value and history record are saved together or not at all.
 *
 * When changing several products, go through them in the same order (sorted by
 * id) so that two transactions can never wait for each other forever.
 */
export async function changeStock(tx: Database, ctx: Ctx, change: StockChange): Promise<void> {
  const [product] = await tx
    .select()
    .from(products)
    .where(and(eq(products.workspaceId, ctx.workspaceId), eq(products.id, change.productId)))
    .for("update");
  if (!product) throw notFound("product");

  // The same form was sent twice. The first one was saved, so all is well.
  if (change.requestId) {
    const [saved] = await tx
      .select({ id: stockMovements.id })
      .from(stockMovements)
      .where(
        and(eq(stockMovements.workspaceId, ctx.workspaceId), eq(stockMovements.requestId, change.requestId)),
      );
    if (saved) return;
  }

  if (product.archivedAt) {
    throw new AppError("conflict", `${product.name} is archived. Restore it before changing its stock.`);
  }

  // A shared lock: the location can't be archived while stock is moving there.
  const [location] = await tx
    .select()
    .from(locations)
    .where(and(eq(locations.workspaceId, ctx.workspaceId), eq(locations.id, change.locationId)))
    .for("share");
  if (!location) throw notFound("location");
  if (location.archivedAt) {
    throw new AppError("conflict", `${location.name} is archived. Restore it before changing its stock.`);
  }

  const levelKey = and(
    eq(stockLevels.workspaceId, ctx.workspaceId),
    eq(stockLevels.productId, product.id),
    eq(stockLevels.locationId, location.id),
  );
  const [level] = await tx.select({ quantity: stockLevels.quantity }).from(stockLevels).where(levelKey);
  const before = level?.quantity ?? 0;
  const after = "counted" in change.quantity ? change.quantity.counted : before + change.quantity.change;
  const difference = after - before;

  if (difference === 0) {
    throw new AppError("invalid", "The quantity is already the same, so there is nothing to change.", {
      quantity: `${location.name} already has ${before}.`,
    });
  }
  if (after < 0) {
    throw new AppError("conflict", `Not enough stock. ${location.name} has ${before} of ${product.name}.`, {
      quantity: `Only ${before} in ${location.name}.`,
    });
  }
  if (product.totalQuantity + difference > MAX_QUANTITY) {
    throw new AppError("invalid", "That quantity is too large.", { quantity: "This number is too large." });
  }

  const isTransfer = change.type === "transfer_in" || change.type === "transfer_out";
  const valueChange = isTransfer ? 0n : valueOfChange(product, difference, change.incomingValueMinor);

  await tx
    .insert(stockLevels)
    .values({
      workspaceId: ctx.workspaceId,
      productId: product.id,
      locationId: location.id,
      quantity: after,
    })
    .onConflictDoUpdate({
      target: [stockLevels.productId, stockLevels.locationId],
      set: { quantity: after },
    });

  if (!isTransfer) {
    await tx
      .update(products)
      .set({
        totalQuantity: product.totalQuantity + difference,
        stockValueMinor: product.stockValueMinor + valueChange,
      })
      .where(and(eq(products.workspaceId, ctx.workspaceId), eq(products.id, product.id)));
  }

  await tx.insert(stockMovements).values({
    workspaceId: ctx.workspaceId,
    productId: product.id,
    locationId: location.id,
    type: change.type,
    reason: change.reason,
    note: change.note ?? "",
    userId: ctx.userId,
    userName: ctx.userName,
    quantityBefore: before,
    quantityChange: difference,
    quantityAfter: after,
    valueChangeMinor: valueChange,
    transferId: change.transferId,
    receiptId: change.receiptId,
    requestId: change.requestId,
  });
}

/**
 * Weighted average cost. Stock leaves at the current average, and the last unit
 * takes whatever value is left, so rounding can never leave cents behind.
 */
export function valueOfChange(
  product: { totalQuantity: number; stockValueMinor: bigint; costMinor: bigint },
  difference: number,
  incomingValueMinor?: bigint,
): bigint {
  const total = BigInt(product.totalQuantity);
  if (difference < 0) {
    return -divideRounded(product.stockValueMinor * BigInt(-difference), total);
  }
  if (incomingValueMinor !== undefined) return incomingValueMinor;
  if (total === 0n) return product.costMinor * BigInt(difference);
  return divideRounded(product.stockValueMinor * BigInt(difference), total);
}

/** Adds, removes or counts stock of one product at one location. */
export async function adjustStock(db: Database, ctx: Ctx, input: AdjustmentInput): Promise<void> {
  requirePermission(ctx, "stock.adjust");
  const quantity =
    input.mode === "count"
      ? { counted: input.quantity }
      : { change: input.mode === "in" ? input.quantity : -input.quantity };
  await db.transaction((tx) =>
    changeStock(tx, ctx, {
      productId: input.productId,
      locationId: input.locationId,
      quantity,
      type: input.mode,
      reason: input.reason,
      note: input.note,
      requestId: input.requestId,
    }),
  );
}

/** Moves stock between two locations. Everything moves, or nothing does. */
export async function transferStock(db: Database, ctx: Ctx, input: TransferInput): Promise<void> {
  requirePermission(ctx, "stock.transfer");
  const items = [...input.items].sort((a, b) => (a.productId < b.productId ? -1 : 1));

  try {
    await db.transaction(async (tx) => {
      const own = await tx
        .select({ id: locations.id })
        .from(locations)
        .where(
          and(
            eq(locations.workspaceId, ctx.workspaceId),
            inArray(locations.id, [input.fromLocationId, input.toLocationId]),
          ),
        )
        .orderBy(locations.id)
        .for("share");
      if (own.length !== 2) throw notFound("location");

      const [transfer] = await tx
        .insert(transfers)
        .values({
          workspaceId: ctx.workspaceId,
          fromLocationId: input.fromLocationId,
          toLocationId: input.toLocationId,
          note: input.note,
          userId: ctx.userId,
          userName: ctx.userName,
          requestId: input.requestId,
        })
        .returning({ id: transfers.id });

      for (const item of items) {
        const shared = {
          productId: item.productId,
          reason: "transfer",
          note: input.note,
          transferId: transfer.id,
        };
        await changeStock(tx, ctx, {
          ...shared,
          locationId: input.fromLocationId,
          quantity: { change: -item.quantity },
          type: "transfer_out",
        });
        await changeStock(tx, ctx, {
          ...shared,
          locationId: input.toLocationId,
          quantity: { change: item.quantity },
          type: "transfer_in",
        });
        await tx.insert(transferItems).values({
          workspaceId: ctx.workspaceId,
          transferId: transfer.id,
          productId: item.productId,
          quantity: item.quantity,
        });
      }
    });
  } catch (error) {
    if (isUniqueViolation(error, "transfers_request_unique")) return;
    throw error;
  }
}
