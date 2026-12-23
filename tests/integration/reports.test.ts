import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/db";
import { products, stockMovements } from "@/db/schema";
import { slowest, weeksLeft } from "@/lib/reports";
import type { Ctx } from "@/server/context";
import { DEMO_WORKSPACE_ID, restoreDemo } from "@/server/demo/seed";
import { changeOrderStatus, createOrder, getOrder } from "@/server/services/orders";
import { receiveOrder } from "@/server/services/receiving";
import { getMovers, getSpending, getStockValueByCategory, getStockValueHistory } from "@/server/services/reports";
import { adjustStock } from "@/server/services/stock";
import { createSupplier } from "@/server/services/suppliers";
import { addTeammate, createTestCompany, createTestDb } from "../helpers/db";
import { orderInput, supplierInput } from "../helpers/orders";
import { addLocation, addProduct, adjustment, readStock } from "../helpers/stock";

let db: Database;
let close: () => Promise<void>;
let ctx: Ctx;
let shop: string;
beforeAll(async () => {
  ({ db, close } = await createTestDb());
  ctx = await createTestCompany(db);
  shop = await addLocation(db, ctx);
});
afterAll(() => close());

const later = (days: number) => new Date(Date.now() + days * 86_400_000);

it("counts only sold and used stock as moving", async () => {
  const [fast, slow, empty] = [await addProduct(db, ctx, { name: "Fast" }), await addProduct(db, ctx, { name: "Slow" }), await addProduct(db, ctx, { name: "Empty" })];
  const out = (product: string, quantity: number, reason: "sold" | "used" | "damaged" | "lost") =>
    adjustStock(db, ctx, { ...adjustment("out", product, shop, quantity), mode: "out", reason });
  await adjustStock(db, ctx, adjustment("in", fast, shop, 100));
  await adjustStock(db, ctx, adjustment("in", slow, shop, 50));
  await out(fast, 6, "sold");
  await out(fast, 2, "used");
  await out(fast, 30, "damaged");
  await out(slow, 5, "lost");
  const movers = await getMovers(db, ctx, "4w");
  expect(movers.map((m) => [m.name, m.units, m.perWeek])).toEqual([["Fast", 8, 2], ["Empty", 0, 0], ["Slow", 0, 0]]);
  expect(weeksLeft(movers[0].stock, movers[0].perWeek)).toBe(31);
  expect(movers[1].lastDay).toBeNull();
  // A product without stock can't be a slow mover.
  expect(slowest(movers, 5).map((m) => m.id)).toEqual([slow, fast]);
  expect(empty).toBeTruthy();
  // Five weeks later, nothing moved in the last four weeks.
  expect((await getMovers(db, ctx, "4w", later(35))).every((m) => m.units === 0)).toBe(true);
});

it("adds up spending per supplier, with shipping and duty", async () => {
  const own = await createTestCompany(db);
  const place = await addLocation(db, own);
  const product = await addProduct(db, own);
  for (const [name, cost] of [["Small", 100n], ["Big", 1000n]] as const) {
    const supplier = await createSupplier(db, own, supplierInput({ name }));
    const id = await createOrder(db, own, randomUUID(), orderInput(supplier, place, [[product, 10, cost]]));
    await changeOrderStatus(db, own, id, 1, "approved");
    await changeOrderStatus(db, own, id, 2, "sent");
    // Ordered but not received yet, so not spent.
    if (name === "Big") expect((await getSpending(db, own, "4w")).suppliers).toHaveLength(1);
    const { order, items } = await getOrder(db, own, id);
    await receiveOrder(db, own, id, {
      requestId: randomUUID(), version: order.version, shippingMinor: 55n, dutyMinor: 5n, note: "",
      items: [{ orderItemId: items[0].id, quantity: 4 }],
    });
  }
  const report = await getSpending(db, own, "13w");
  expect(report.suppliers.map((s) => [s.name, s.deliveries, s.goods, s.shipping, s.duty, s.total])).toEqual([
    ["Big", 1, 4000n, 55n, 5n, 4060n],
    ["Small", 1, 400n, 55n, 5n, 460n],
  ]);
  expect(report.total).toBe(4520n);
  expect(report.buckets).toHaveLength(13);
  expect(report.buckets.at(-1)?.total).toBe(4520n);
  expect((await getSpending(db, ctx, "13w")).suppliers).toEqual([]);
  expect((await getSpending(db, own, "52w")).buckets).toHaveLength(13);
});

it("ends the value history at today's stock value", async () => {
  await restoreDemo(db);
  const demo: Ctx = { workspaceId: DEMO_WORKSPACE_ID, userId: "demo-admin", userName: "Mara", role: "admin", isDemo: true };
  const rows = await db.select().from(products).where(eq(products.workspaceId, DEMO_WORKSPACE_ID));
  const value = rows.reduce((sum, row) => sum + row.stockValueMinor, 0n);
  for (const period of ["4w", "13w", "52w"] as const) {
    expect((await getStockValueHistory(db, demo, period)).at(-1)?.value).toBe(value);
  }
  expect(await getStockValueHistory(db, demo, "4w")).toHaveLength(28);
  expect((await getStockValueByCategory(db, demo)).reduce((sum, row) => sum + row.value, 0n)).toBe(value);
  // The money received in the spending report is the same money that went into stock.
  const receipts = (await db.select().from(stockMovements).where(eq(stockMovements.workspaceId, DEMO_WORKSPACE_ID)))
    .filter((m) => m.type === "receipt");
  expect((await getSpending(db, demo, "52w")).total).toBe(receipts.reduce((sum, m) => sum + m.valueChangeMinor, 0n));
});

describe("access", () => {
  it("is refused for staff", async () => {
    const staff = await addTeammate(db, ctx, "staff");
    for (const report of [getMovers, getSpending, getStockValueHistory]) {
      await expect(report(db, staff, "4w")).rejects.toMatchObject({ code: "forbidden" });
    }
  });

  it("starts the value history at the first stock", async () => {
    const own = await createTestCompany(db);
    expect(await getStockValueHistory(db, own, "4w")).toHaveLength(28);
    const place = await addLocation(db, own);
    const product = await addProduct(db, own);
    await adjustStock(db, own, adjustment("in", product, place, 2));
    expect(await getStockValueHistory(db, own, "52w")).toEqual([
      { day: new Date().toISOString().slice(0, 10), value: (await readStock(db, product)).value },
    ]);
  });
});
