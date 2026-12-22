import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Database } from "@/db";
import { products, stockLevels, stockMovements, transfers } from "@/db/schema";
import type { Ctx } from "@/server/context";
import { setLocationArchived } from "@/server/services/locations";
import { setProductArchived } from "@/server/services/products";
import { adjustStock, changeStock, transferStock } from "@/server/services/stock";
import { addTeammate, createTestCompany, createTestDb } from "../helpers/db";
import { addLocation, addProduct, adjustment, readStock } from "../helpers/stock";

let db: Database;
let close: () => Promise<void>;
let ctx: Ctx;
let product: string;
let shop: string;
let store: string;

beforeAll(async () => ({ db, close } = await createTestDb()));
afterAll(() => close());
beforeEach(async () => {
  ctx = await createTestCompany(db);
  product = await addProduct(db, ctx, { costMinor: 333n });
  shop = await addLocation(db, ctx, "Shop");
  store = await addLocation(db, ctx, "Store");
});

describe("changing stock", () => {
  it("saves the quantity, value and history together", async () => {
    await adjustStock(db, ctx, adjustment("in", product, shop, 10, { note: "First box" }));
    await adjustStock(db, ctx, adjustment("out", product, shop, 4));
    await adjustStock(db, ctx, adjustment("count", product, shop, 7));

    const stock = await readStock(db, product);
    expect(stock).toMatchObject({ total: 7, value: 2331n, levels: { [shop]: 7 } });
    expect(stock.history.map((h) => [h.type, h.quantityBefore, h.quantityChange, h.quantityAfter])).toEqual([
      ["in", 0, 10, 10],
      ["out", 10, -4, 6],
      ["count", 6, 1, 7],
    ]);
    expect(stock.history[0]).toMatchObject({
      userId: ctx.userId,
      userName: ctx.userName,
      reason: "opening",
      note: "First box",
      valueChangeMinor: 3330n,
    });
  });

  it("never goes below zero, and saves nothing when it would", async () => {
    await adjustStock(db, ctx, adjustment("in", product, shop, 3));
    await expect(adjustStock(db, ctx, adjustment("out", product, shop, 4))).rejects.toThrow(/Not enough stock/);
    // Stock at another location doesn't count.
    await expect(adjustStock(db, ctx, adjustment("out", product, store, 1))).rejects.toThrow(/Not enough stock/);
    expect(await readStock(db, product)).toMatchObject({ total: 3, history: { length: 1 } });
  });

  it("is also protected by the database itself", async () => {
    await adjustStock(db, ctx, adjustment("in", product, shop, 1));
    await expect(
      db.update(stockLevels).set({ quantity: -1 }).where(eq(stockLevels.productId, product)),
    ).rejects.toThrow();
    await expect(
      db.update(products).set({ totalQuantity: -1 }).where(eq(products.id, product)),
    ).rejects.toThrow();
  });

  it("undoes everything when a later part of the same transaction fails", async () => {
    await expect(
      db.transaction(async (tx) => {
        await changeStock(tx, ctx, {
          productId: product,
          locationId: shop,
          quantity: { change: 5 },
          type: "in",
          reason: "found",
        });
        throw new Error("later failure");
      }),
    ).rejects.toThrow("later failure");
    expect(await readStock(db, product)).toMatchObject({ total: 0, value: 0n, levels: {}, history: [] });
  });

  it("saves the same form only once, even when the stock is gone by then", async () => {
    await adjustStock(db, ctx, adjustment("in", product, shop, 5));
    const sale = adjustment("out", product, shop, 5);
    await adjustStock(db, ctx, sale);
    await adjustStock(db, ctx, sale);
    expect(await readStock(db, product)).toMatchObject({ total: 0, value: 0n, history: { length: 2 } });
  });

  it("does not allow history to be edited", async () => {
    await adjustStock(db, ctx, adjustment("in", product, shop, 5));
    await expect(
      db.update(stockMovements).set({ note: "changed" }).where(eq(stockMovements.productId, product)),
    ).rejects.toThrow();
  });
});

describe("transfers", () => {
  const transfer = (quantity: number, extra = {}) => ({
    fromLocationId: shop,
    toLocationId: store,
    requestId: randomUUID(),
    note: "",
    items: [{ productId: product, quantity }],
    ...extra,
  });

  it("moves stock without changing the total or its value", async () => {
    await adjustStock(db, ctx, adjustment("in", product, shop, 10));
    await transferStock(db, ctx, transfer(4));
    const stock = await readStock(db, product);
    expect(stock).toMatchObject({ total: 10, value: 3330n, levels: { [shop]: 6, [store]: 4 } });
    expect(stock.history.slice(1).map((h) => [h.type, h.quantityChange, h.valueChangeMinor])).toEqual([
      ["transfer_out", -4, 0n],
      ["transfer_in", 4, 0n],
    ]);
  });

  it("moves nothing when one product is short", async () => {
    const second = await addProduct(db, ctx);
    await adjustStock(db, ctx, adjustment("in", product, shop, 10));
    await adjustStock(db, ctx, adjustment("in", second, shop, 1));
    const items = [
      { productId: product, quantity: 5 },
      { productId: second, quantity: 2 },
    ];
    await expect(transferStock(db, ctx, transfer(0, { items }))).rejects.toThrow(/Not enough stock/);
    expect((await readStock(db, product)).levels).toEqual({ [shop]: 10 });
    expect(await db.select().from(transfers).where(eq(transfers.workspaceId, ctx.workspaceId))).toHaveLength(0);
  });

  it("moves the stock once when the form is sent twice", async () => {
    await adjustStock(db, ctx, adjustment("in", product, shop, 10));
    const input = transfer(6);
    await transferStock(db, ctx, input);
    await transferStock(db, ctx, input);
    expect((await readStock(db, product)).levels).toEqual({ [shop]: 4, [store]: 6 });
  });
});

describe("archiving", () => {
  it("is blocked while there is stock", async () => {
    await adjustStock(db, ctx, adjustment("in", product, shop, 2));
    await expect(setProductArchived(db, ctx, product, true)).rejects.toThrow(/still have 2/);
    await expect(setLocationArchived(db, ctx, shop, true)).rejects.toThrow(/still has stock/);

    await adjustStock(db, ctx, adjustment("out", product, shop, 2));
    await setProductArchived(db, ctx, product, true);
    await setLocationArchived(db, ctx, shop, true);
    await expect(adjustStock(db, ctx, adjustment("in", product, store, 1))).rejects.toThrow(/archived/);
  });

  it("keeps at least one location in use", async () => {
    const other = await createTestCompany(db);
    const { locations } = await import("@/db/schema");
    const [only] = await db.select().from(locations).where(eq(locations.workspaceId, other.workspaceId));
    await expect(setLocationArchived(db, other, only.id, true)).rejects.toThrow(/at least one/);
  });
});

describe("roles", () => {
  it("lets staff adjust stock but not transfer it", async () => {
    const staff = await addTeammate(db, ctx, "staff");
    await adjustStock(db, staff, adjustment("in", product, shop, 2));
    expect((await readStock(db, product)).history[0].userName).toBe("Test staff");
    await expect(
      transferStock(db, staff, {
        fromLocationId: shop,
        toLocationId: store,
        requestId: randomUUID(),
        note: "",
        items: [{ productId: product, quantity: 1 }],
      }),
    ).rejects.toThrow(/role doesn't allow/);
  });
});
