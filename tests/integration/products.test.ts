import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Database } from "@/db";
import { stockLevels } from "@/db/schema";
import type { Ctx } from "@/server/context";
import { getDashboard, listMovements, listTransfers } from "@/server/services/history";
import {
  createLocation,
  getLocation,
  listLocations,
  listStockAtLocation,
  setLocationArchived,
  updateLocation,
} from "@/server/services/locations";
import { previewImport, runImport } from "@/server/services/product-import";
import {
  getProduct,
  getStockByLocation,
  listCategories,
  listProducts,
  setProductArchived,
  updateProduct,
} from "@/server/services/products";
import { adjustStock, transferStock } from "@/server/services/stock";
import { addTeammate, createTestCompany, createTestDb } from "../helpers/db";
import { addLocation, addProduct, adjustment, productInput, readStock } from "../helpers/stock";

let db: Database;
let close: () => Promise<void>;
let ctx: Ctx;
beforeAll(async () => ({ db, close } = await createTestDb()));
afterAll(() => close());
beforeEach(async () => {
  ctx = await createTestCompany(db);
});

const names = async (filters: Parameters<typeof listProducts>[2]) =>
  (await listProducts(db, ctx, filters)).rows.map((p) => p.name);

describe("products", () => {
  it("can be searched, filtered and sorted", async () => {
    const place = await addLocation(db, ctx);
    const mug = await addProduct(db, ctx, { sku: "K-1", name: "Blue mug", category: "Kitchen", reorderLevel: 5 });
    await addProduct(db, ctx, { sku: "T-1", name: "Tape 100% cotton", category: "Tools" });
    const rope = await addProduct(db, ctx, { sku: "T-2", name: "Rope", category: "Tools" });
    await adjustStock(db, ctx, adjustment("in", mug, place, 5));
    await adjustStock(db, ctx, adjustment("in", rope, place, 50));

    expect(await names({})).toEqual(["Blue mug", "Rope", "Tape 100% cotton"]);
    expect(await names({ q: "MUG" })).toEqual(["Blue mug"]);
    expect(await names({ q: "t-2" })).toEqual(["Rope"]);
    // Special search characters are treated as normal text.
    expect(await names({ q: "%" })).toEqual(["Tape 100% cotton"]);
    expect(await names({ category: "Tools", sort: "stock" })).toEqual(["Tape 100% cotton", "Rope"]);
    expect(await names({ stock: "low" })).toEqual(["Blue mug", "Tape 100% cotton"]);
    expect(await names({ stock: "out" })).toEqual(["Tape 100% cotton"]);
    expect(await listCategories(db, ctx)).toEqual(["Kitchen", "Tools"]);
  });

  it("refuses a SKU that is already used, in any letter case", async () => {
    await addProduct(db, ctx, { sku: "ABC" });
    await expect(addProduct(db, ctx, { sku: "abc" })).rejects.toMatchObject({
      fieldErrors: { sku: expect.stringMatching(/already uses/) },
    });
    // Another company can use it.
    await addProduct(db, await createTestCompany(db), { sku: "ABC" });
  });

  it("can be archived and restored", async () => {
    const id = await addProduct(db, ctx, { name: "Old lamp" });
    await setProductArchived(db, ctx, id, true);
    expect(await names({})).toEqual([]);
    expect(await names({ status: "archived" })).toEqual(["Old lamp"]);
    await setProductArchived(db, ctx, id, false);
    expect(await names({})).toEqual(["Old lamp"]);
  });
});

describe("CSV import", () => {
  const file = [
    "sku,name,price,cost,reorder_level",
    "NEW-1,New thing,10.00,4.00,3",
    "OLD-1,,12.00,,",
    "BAD-1,,x,1,1",
    "new-1,Repeated,1,1,1",
  ].join("\n");

  it("reports each row, and saves only the good ones", async () => {
    const old = await addProduct(db, ctx, { sku: "OLD-1", name: "Old thing", costMinor: 500n });
    const place = await addLocation(db, ctx);
    await adjustStock(db, ctx, adjustment("in", old, place, 9));

    const preview = await previewImport(db, ctx, "USD", file);
    expect(preview.map((r) => [r.row, r.result])).toEqual([[2, "new"], [3, "update"], [4, "error"], [5, "error"]]);
    expect(preview[2].errors).toHaveLength(2);
    expect(preview[3].errors[0]).toMatch(/row 2/);
    expect(await names({})).toEqual(["Old thing"]);

    const result = await runImport(db, ctx, "USD", file);
    expect(result).toMatchObject({ created: 1, updated: 1, skipped: { length: 2 } });
    expect(await getProduct(db, ctx, old)).toMatchObject({
      name: "Old thing",
      priceMinor: 1200n,
      costMinor: 500n,
      totalQuantity: 9,
    });
  });
});

describe("company separation", () => {
  it("never shows or changes another company's data", async () => {
    const product = await addProduct(db, ctx, { name: "Secret" });
    const place = await addLocation(db, ctx, "Secret place");
    const second = await addLocation(db, ctx, "Second place");
    await adjustStock(db, ctx, adjustment("in", product, place, 5));
    await transferStock(db, ctx, {
      fromLocationId: place,
      toLocationId: second,
      requestId: randomUUID(),
      note: "",
      items: [{ productId: product, quantity: 1 }],
    });

    const other = await createTestCompany(db, "Other Co");
    const otherProduct = await addProduct(db, other);
    const otherPlace = await addLocation(db, other);

    // Reading
    expect((await listProducts(db, other, {})).rows.map((p) => p.id)).toEqual([otherProduct]);
    await expect(getProduct(db, other, product)).rejects.toThrow(/couldn't find/);
    await expect(getLocation(db, other, place)).rejects.toThrow(/couldn't find/);
    expect((await getStockByLocation(db, other, product)).every((l) => l.quantity === 0)).toBe(true);
    expect(await listStockAtLocation(db, other, place)).toEqual([]);
    expect((await listLocations(db, other)).map((l) => l.name)).not.toContain("Secret place");
    expect((await listMovements(db, other)).total).toBe(0);
    expect((await listMovements(db, other, { productId: product })).total).toBe(0);
    expect((await listTransfers(db, other)).total).toBe(0);
    expect((await getDashboard(db, other)).totals).toMatchObject({ value: 0n, units: 0, products: 1 });

    // Changing
    await expect(updateProduct(db, other, product, productInput())).rejects.toThrow(/couldn't find/);
    await expect(setProductArchived(db, other, product, true)).rejects.toThrow(/couldn't find/);
    await expect(updateLocation(db, other, place, { name: "Mine", address: "" })).rejects.toThrow(/couldn't find/);
    await expect(setLocationArchived(db, other, place, true)).rejects.toThrow(/couldn't find/);
    await expect(adjustStock(db, other, adjustment("out", product, place, 1))).rejects.toThrow(/couldn't find/);
    await expect(adjustStock(db, other, adjustment("in", otherProduct, place, 1))).rejects.toThrow(/couldn't find/);
    await expect(
      transferStock(db, other, {
        fromLocationId: otherPlace,
        toLocationId: place,
        requestId: randomUUID(),
        note: "",
        items: [{ productId: otherProduct, quantity: 1 }],
      }),
    ).rejects.toThrow(/couldn't find/);
    expect((await readStock(db, product)).levels).toEqual({ [place]: 4, [second]: 1 });
  });

  it("is enforced by the database links too", async () => {
    const product = await addProduct(db, ctx);
    const other = await createTestCompany(db);
    const otherPlace = await addLocation(db, other);
    await expect(
      db.insert(stockLevels).values({
        workspaceId: ctx.workspaceId,
        productId: product,
        locationId: otherPlace,
        quantity: 1,
      }),
    ).rejects.toThrow();
  });
});

describe("roles", () => {
  it("stops staff from managing products and locations on the server", async () => {
    const staff = await addTeammate(db, ctx, "staff");
    const product = await addProduct(db, ctx);
    const denied = /role doesn't allow/;
    await expect(addProduct(db, staff)).rejects.toThrow(denied);
    await expect(updateProduct(db, staff, product, productInput())).rejects.toThrow(denied);
    await expect(setProductArchived(db, staff, product, true)).rejects.toThrow(denied);
    await expect(createLocation(db, staff, { name: "X", address: "" })).rejects.toThrow(denied);
    await expect(previewImport(db, staff, "USD", "sku\nA")).rejects.toThrow(denied);
    await expect(runImport(db, staff, "USD", "sku\nA")).rejects.toThrow(denied);
    expect((await listProducts(db, staff, {})).total).toBe(1);
  });
});
