import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Database } from "@/db";
import type { Ctx } from "@/server/context";
import { hitRateLimit } from "@/server/rate-limit";
import { setProductArchived } from "@/server/services/products";
import { adjustStock, transferStock } from "@/server/services/stock";
import { createTestCompany } from "../helpers/db";
import { startPostgres } from "../helpers/postgres";
import { addLocation, addProduct, adjustment, readStock } from "../helpers/stock";

// These tests use a real Postgres server with ten connections working at once.
let db: Database;
let stop: () => Promise<void>;
let ctx: Ctx;
let product: string;
let shop: string;
let store: string;

beforeAll(async () => ({ db, stop } = await startPostgres()), 120_000);
afterAll(() => stop());
beforeEach(async () => {
  ctx = await createTestCompany(db);
  product = await addProduct(db, ctx);
  shop = await addLocation(db, ctx);
  store = await addLocation(db, ctx);
});

const times = <T>(n: number, work: (i: number) => Promise<T>) =>
  Promise.allSettled(Array.from({ length: n }, (_, i) => work(i)));
const succeeded = (results: PromiseSettledResult<unknown>[]) =>
  results.filter((r) => r.status === "fulfilled").length;

describe("many people at the same time", () => {
  it("loses no update to the same stock", async () => {
    const results = await times(30, () => adjustStock(db, ctx, adjustment("in", product, shop, 1)));
    expect(succeeded(results)).toBe(30);
    const stock = await readStock(db, product);
    expect(stock).toMatchObject({ total: 30, value: 12000n, levels: { [shop]: 30 } });
    expect(stock.history.map((h) => h.quantityAfter)).toEqual(Array.from({ length: 30 }, (_, i) => i + 1));
  });

  it("sells the last items only once", async () => {
    await adjustStock(db, ctx, adjustment("in", product, shop, 5));
    const results = await times(20, () => adjustStock(db, ctx, adjustment("out", product, shop, 1)));
    expect(succeeded(results)).toBe(5);
    expect(await readStock(db, product)).toMatchObject({ total: 0, value: 0n, history: { length: 6 } });
  });

  it("saves a form once when it is sent many times at once", async () => {
    const input = adjustment("in", product, shop, 7);
    const results = await times(10, () => adjustStock(db, ctx, input));
    expect(succeeded(results)).toBe(10);
    expect(await readStock(db, product)).toMatchObject({ total: 7, history: { length: 1 } });
  });

  it("handles transfers in both directions without getting stuck", async () => {
    const second = await addProduct(db, ctx);
    for (const p of [product, second]) {
      for (const l of [shop, store]) await adjustStock(db, ctx, adjustment("in", p, l, 50));
    }
    const results = await times(20, (i) =>
      transferStock(db, ctx, {
        fromLocationId: i % 2 ? shop : store,
        toLocationId: i % 2 ? store : shop,
        requestId: randomUUID(),
        note: "",
        items: (i % 3 ? [product, second] : [second, product]).map((productId) => ({ productId, quantity: 1 })),
      }),
    );
    expect(succeeded(results)).toBe(20);
    for (const p of [product, second]) {
      expect(await readStock(db, p)).toMatchObject({ total: 100, levels: { [shop]: 50, [store]: 50 } });
    }
  });

  it("can't archive a product while stock is being added", async () => {
    await Promise.allSettled([
      adjustStock(db, ctx, adjustment("in", product, shop, 1)),
      setProductArchived(db, ctx, product, true),
    ]);
    const { products } = await import("@/db/schema");
    const { eq } = await import("drizzle-orm");
    const [row] = await db.select().from(products).where(eq(products.id, product));
    expect(row.archivedAt !== null && row.totalQuantity > 0).toBe(false);
  });

  it("counts login attempts correctly when they arrive together", async () => {
    const results = await times(20, () => hitRateLimit(db, { key: "parallel", max: 5, windowSeconds: 60 }));
    expect(succeeded(results)).toBe(5);
  });
});
