import { randomUUID } from "node:crypto";
import { and, asc, eq } from "drizzle-orm";
import type { Database } from "@/db";
import { products, stockLevels, stockMovements } from "@/db/schema";
import type { AdjustmentInput } from "@/lib/validation/stock";
import type { ProductInput } from "@/lib/validation/products";
import type { Ctx } from "@/server/context";
import { createLocation } from "@/server/services/locations";
import { createProduct } from "@/server/services/products";

let n = 0;

export const productInput = (values: Partial<ProductInput> = {}): ProductInput => ({
  sku: `SKU-${++n}`,
  name: `Product ${n}`,
  category: "",
  description: "",
  priceMinor: 1000n,
  costMinor: 400n,
  reorderLevel: 0,
  reorderQuantity: 0,
  imageUrl: null,
  ...values,
});

export const addProduct = (db: Database, ctx: Ctx, values?: Partial<ProductInput>) =>
  createProduct(db, ctx, productInput(values));

export const addLocation = (db: Database, ctx: Ctx, name = `Location ${++n}`) =>
  createLocation(db, ctx, { name, address: "" });

export function adjustment(
  mode: "in" | "out" | "count",
  productId: string,
  locationId: string,
  quantity: number,
  extra: { requestId?: string; note?: string } = {},
): AdjustmentInput {
  const base = { productId, locationId, quantity, requestId: randomUUID(), note: "", ...extra };
  if (mode === "in") return { ...base, mode, reason: "opening" };
  if (mode === "out") return { ...base, mode, reason: "sold" };
  return { ...base, mode, reason: "count" };
}

export async function readStock(db: Database, productId: string) {
  const [product] = await db.select().from(products).where(eq(products.id, productId));
  const levels = await db.select().from(stockLevels).where(eq(stockLevels.productId, productId));
  const history = await db
    .select()
    .from(stockMovements)
    .where(eq(stockMovements.productId, productId))
    .orderBy(asc(stockMovements.sequence));
  return {
    total: product.totalQuantity,
    value: product.stockValueMinor,
    levels: Object.fromEntries(levels.map((l) => [l.locationId, l.quantity])),
    history,
  };
}

export const levelOf = async (db: Database, productId: string, locationId: string) => {
  const [row] = await db
    .select()
    .from(stockLevels)
    .where(and(eq(stockLevels.productId, productId), eq(stockLevels.locationId, locationId)));
  return row?.quantity ?? 0;
};
