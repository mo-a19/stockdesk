import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Database } from "@/db";
import { products, receiptItems, receipts, stockMovements } from "@/db/schema";
import type { ReceiptInput } from "@/lib/validation/orders";
import type { Ctx } from "@/server/context";
import { changeOrderStatus, createOrder, getOrder, listOrders } from "@/server/services/orders";
import { listReceipts, receiveOrder } from "@/server/services/receiving";
import { countLowStock, createLowStockDrafts, getReorderFacts, listLowStock } from "@/server/services/reorder";
import { adjustStock } from "@/server/services/stock";
import { createSupplier, saveSupplierProduct, setSupplierArchived } from "@/server/services/suppliers";
import { addTeammate, createTestCompany, createTestDb } from "../helpers/db";
import { orderInput, supplierInput } from "../helpers/orders";
import { addLocation, addProduct, adjustment, readStock } from "../helpers/stock";

let db: Database;
let close: () => Promise<void>;
let ctx: Ctx;
let supplier: string;
let location: string;
let mug: string;
let bowl: string;

beforeAll(async () => ({ db, close } = await createTestDb()));
afterAll(() => close());
beforeEach(async () => {
  ctx = await createTestCompany(db);
  supplier = await createSupplier(db, ctx, supplierInput({ name: "Clay Works" }));
  location = await addLocation(db, ctx);
  mug = await addProduct(db, ctx, { name: "Mug" });
  bowl = await addProduct(db, ctx, { name: "Bowl" });
});

async function sentOrder(items: [string, number, bigint][] = [[mug, 10, 300n], [bowl, 4, 1000n]]) {
  const id = await createOrder(db, ctx, randomUUID(), orderInput(supplier, location, items));
  await changeOrderStatus(db, ctx, id, 1, "approved");
  await changeOrderStatus(db, ctx, id, 2, "sent");
  return id;
}

/** A delivery of the given quantities, in the order of the lines on the order. */
async function delivery(id: string, quantities: number[], extra: Partial<ReceiptInput> = {}): Promise<ReceiptInput> {
  const { order, items } = await getOrder(db, ctx, id);
  return {
    requestId: randomUUID(),
    version: order.version,
    shippingMinor: 0n,
    dutyMinor: 0n,
    note: "",
    items: quantities.flatMap((quantity, i) => (quantity ? [{ orderItemId: items[i].id, quantity }] : [])),
    ...extra,
  };
}

const receive = async (id: string, quantities: number[], extra?: Partial<ReceiptInput>, who = ctx) =>
  receiveOrder(db, who, id, await delivery(id, quantities, extra));

describe("receiving", () => {
  it("receives a part and then the rest", async () => {
    const id = await sentOrder();
    await receive(id, [6, 0]);
    let details = await getOrder(db, ctx, id);
    expect(details.order.status).toBe("partly_received");
    expect(details.items.map((i) => i.receivedQuantity)).toEqual([6, 0]);
    expect(await readStock(db, mug)).toMatchObject({ total: 6, value: 1800n, levels: { [location]: 6 } });
    expect((await readStock(db, bowl)).total).toBe(0);

    await receive(id, [4, 4]);
    details = await getOrder(db, ctx, id);
    expect(details.order.status).toBe("received");
    expect(details.events.map((e) => e.action).slice(0, 2)).toEqual(["received_all", "received_part"]);
    const stock = await readStock(db, mug);
    expect(stock).toMatchObject({ total: 10, value: 3000n });
    expect(stock.history).toMatchObject([
      { type: "receipt", quantityBefore: 0, quantityChange: 6, quantityAfter: 6, note: "PO-1001", userName: ctx.userName },
      { type: "receipt", quantityBefore: 6, quantityChange: 4, quantityAfter: 10 },
    ]);
    expect(await listReceipts(db, ctx, id)).toHaveLength(2);
    await expect(receive(id, [1, 0])).rejects.toMatchObject({ code: "conflict" });
  });

  it("adds shipping and duty to the weighted average cost, to the cent", async () => {
    await adjustStock(db, ctx, adjustment("in", mug, location, 5)); // 5 at 4.00
    const id = await sentOrder();
    await receive(id, [10, 1], { shippingMinor: 801n, dutyMinor: 333n });
    // Goods 30.00 and 10.00. Shipping 6.01 + 2.00, duty 2.50 + 0.83.
    expect(await readStock(db, mug)).toMatchObject({ total: 15, value: 2000n + 3851n });
    expect(await readStock(db, bowl)).toMatchObject({ total: 1, value: 1283n });
    const [receipt] = await listReceipts(db, ctx, id);
    const add = (key: "shippingMinor" | "dutyMinor") => receipt.items.reduce((sum, item) => sum + item[key], 0n);
    expect([add("shippingMinor"), add("dutyMinor")]).toEqual([801n, 333n]);
    // Selling everything leaves no cents behind.
    await adjustStock(db, ctx, adjustment("out", mug, location, 7));
    await adjustStock(db, ctx, adjustment("out", mug, location, 8));
    expect(await readStock(db, mug)).toMatchObject({ total: 0, value: 0n });
  });

  it("adds the same delivery only once", async () => {
    const id = await sentOrder();
    const input = await delivery(id, [5, 2], { shippingMinor: 100n });
    const first = await receiveOrder(db, ctx, id, input);
    expect(await receiveOrder(db, ctx, id, input)).toBe(first);
    expect(await readStock(db, mug)).toMatchObject({ total: 5, history: { length: 1 } });
    expect(await listReceipts(db, ctx, id)).toHaveLength(1);
    // A second form that was opened before the first was saved is stopped too.
    await expect(receiveOrder(db, ctx, id, { ...input, requestId: randomUUID() })).rejects.toThrow("in the meantime");
  });

  it("never receives more than ordered, and then saves nothing", async () => {
    const id = await sentOrder();
    const { items } = await getOrder(db, ctx, id);
    await expect(receive(id, [3, 5])).rejects.toMatchObject({
      code: "conflict",
      fieldErrors: { [items[1].id]: "Only 4 left to receive." },
    });
    await receive(id, [8, 0]);
    await expect(receive(id, [3, 0])).rejects.toMatchObject({ code: "conflict" });
    expect(await readStock(db, mug)).toMatchObject({ total: 8, history: { length: 1 } });
    expect((await readStock(db, bowl)).history).toEqual([]);
  });

  it("only receives orders that were sent, and keeps what arrived after cancelling", async () => {
    const draft = await createOrder(db, ctx, randomUUID(), orderInput(supplier, location, [[mug, 1, 1n]]));
    await expect(receive(draft, [1])).rejects.toMatchObject({ code: "conflict" });
    const id = await sentOrder();
    await receive(id, [2, 0]);
    const { order } = await getOrder(db, ctx, id);
    await changeOrderStatus(db, ctx, id, order.version, "cancelled");
    await expect(receive(id, [1, 0])).rejects.toMatchObject({ code: "conflict" });
    expect((await readStock(db, mug)).total).toBe(2);
  });

  it("keeps saved deliveries unchanged", async () => {
    const id = await sentOrder();
    const receipt = await receive(id, [1, 0]);
    await expect(db.update(receipts).set({ note: "x" }).where(eq(receipts.id, receipt))).rejects.toThrow();
    await expect(
      db.update(receiptItems).set({ quantity: 9 }).where(eq(receiptItems.receiptId, receipt)),
    ).rejects.toThrow();
  });

  it("is allowed for staff, but not for other companies", async () => {
    const staff = await addTeammate(db, ctx, "staff");
    const stranger = await createTestCompany(db, "Stranger");
    const id = await sentOrder();
    await expect(receive(id, [1, 0], {}, stranger)).rejects.toMatchObject({ code: "not_found" });
    await receive(id, [1, 0], {}, staff);
    expect(await listReceipts(db, stranger, id)).toEqual([]);
    expect((await listReceipts(db, staff, id))[0].userName).toBe(staff.userName);
    // A line of another order can't be received here.
    const other = await getOrder(db, ctx, await sentOrder());
    const input = await delivery(id, [1, 0]);
    input.items[0].orderItemId = other.items[0].id;
    await expect(receiveOrder(db, ctx, id, input)).rejects.toMatchObject({ code: "not_found" });
  });
});

describe("low stock", () => {
  const sell = (supplierId: string, productId: string, costMinor: bigint, preferred = false) =>
    saveSupplierProduct(db, ctx, supplierId, { productId, supplierSku: "", costMinor, preferred });

  it("creates one draft per supplier, once", async () => {
    const other = await createSupplier(db, ctx, supplierInput({ name: "Other" }));
    const low = (name: string) => addProduct(db, ctx, { name, reorderLevel: 5, reorderQuantity: 20 });
    const [a, b, c, orphan] = [await low("A"), await low("B"), await low("C"), await low("Orphan")];
    const plenty = await addProduct(db, ctx, { reorderLevel: 5, reorderQuantity: 20 });
    await adjustStock(db, ctx, adjustment("in", plenty, location, 50));
    await adjustStock(db, ctx, adjustment("in", a, location, 5));
    await sell(supplier, a, 100n);
    await sell(supplier, b, 200n);
    await sell(other, b, 150n, true);
    await sell(other, c, 300n);

    // Mug and Bowl have no stock at all, so they count too.
    expect(await countLowStock(db, ctx)).toBe(6);
    expect(await createLowStockDrafts(db, ctx, location)).toBe(2);
    const { rows } = await listOrders(db, ctx);
    const drafts = await Promise.all(rows.map((row) => getOrder(db, ctx, row.id)));
    const summary = drafts.map((d) => [d.supplier.name, d.order.status, d.items.map((i) => [i.name, i.quantity, i.unitCostMinor])]);
    expect(summary).toContainEqual(["Clay Works", "draft", [["A", 20, 100n]]]);
    expect(summary).toContainEqual(["Other", "draft", expect.arrayContaining([["B", 20, 150n], ["C", 20, 300n]])]);
    // The drafts count as on order, so a second click creates nothing.
    await expect(createLowStockDrafts(db, ctx, location)).rejects.toMatchObject({ code: "conflict" });
    const after = await listLowStock(db, ctx);
    expect(after.find((p) => p.id === a)).toMatchObject({ onOrder: 20, suggested: 0 });
    expect(after.find((p) => p.id === orphan)).toMatchObject({ supplier: null, suggested: 20 });
  });

  it("subtracts what is still on its way and skips archived suppliers", async () => {
    const tray = await addProduct(db, ctx, { reorderLevel: 10, reorderQuantity: 30 });
    const other = await createSupplier(db, ctx, supplierInput());
    await sell(other, tray, 50n, true);
    await sell(supplier, tray, 90n);
    await setSupplierArchived(db, ctx, other, true);
    const id = await sentOrder([[tray, 8, 90n]]);
    await receive(id, [2]);
    const [row] = (await listLowStock(db, ctx)).filter((p) => p.id === tray);
    expect(row).toMatchObject({ totalQuantity: 2, onOrder: 6, suggested: 24, supplier: { id: supplier } });
  });

  describe("before the reorder level", () => {
    const later = (days: number) => new Date(Date.now() + days * 86_400_000);

    /** A product that goes out at 2 a day for 20 days, with 60 left. History can't be edited, so it is added in the past. */
    async function seller(leadTimeDays: number | null, reason = "sold") {
      const product = await addProduct(db, ctx, { name: "Seller", reorderLevel: 5 });
      const maker = await createSupplier(db, ctx, supplierInput({ leadTimeDays }));
      await sell(maker, product, 100n);
      const base = { workspaceId: ctx.workspaceId, productId: product, locationId: location, userId: ctx.userId, userName: "", valueChangeMinor: 0n };
      await db.insert(stockMovements).values([
        { ...base, type: "in", reason: "opening", quantityBefore: 0, quantityChange: 100, quantityAfter: 100, createdAt: later(-19) },
        { ...base, type: "out", reason, quantityBefore: 100, quantityChange: -30, quantityAfter: 70, createdAt: later(-10) },
        { ...base, type: "out", reason, quantityBefore: 70, quantityChange: -10, quantityAfter: 60, createdAt: later(-1) },
      ]);
      await db.update(products).set({ totalQuantity: 60 }).where(eq(products.id, product));
      return product;
    }
    const find = async (product: string, as = ctx) => (await listLowStock(db, as)).find((p) => p.id === product);

    it("warns when a new delivery would come too late, and orders it once", async () => {
      const slow = await seller(30);
      // 60 left is 30 days. With 30 days of delivery and 7 of safety that is 14 short, and a month needs 60.
      expect(await find(slow)).toMatchObject({ low: false, suggested: 74, forecast: { daysLeft: 30, perWeek: 14, due: true } });
      const staff = await addTeammate(db, ctx, "staff");
      expect(await find(slow, staff)).toMatchObject({ suggested: 74, supplier: null });
      expect(await createLowStockDrafts(db, ctx, location)).toBe(1);
      expect(await find(slow)).toBeUndefined();
      await expect(createLowStockDrafts(db, ctx, location)).rejects.toMatchObject({ code: "conflict" });
    });

    it("stays quiet when there is time, and doesn't count broken stock as sales", async () => {
      const quick = await seller(10);
      expect(await find(quick)).toBeUndefined();
      const [row] = await db.select().from(products).where(eq(products.id, quick));
      expect((await getReorderFacts(db, ctx, row)).forecast).toMatchObject({ due: false, daysLeft: 30, quantity: 60 });
      ctx = await createTestCompany(db);
      location = await addLocation(db, ctx);
      const broken = await seller(30, "damaged");
      const [other] = await db.select().from(products).where(eq(products.id, broken));
      expect((await getReorderFacts(db, ctx, other)).forecast).toBeNull();
    });
  });

  it("shows staff what runs low, but not suppliers or the button", async () => {
    const staff = await addTeammate(db, ctx, "staff");
    await sell(supplier, mug, 1n);
    expect((await listLowStock(db, staff)).every((p) => p.supplier === null)).toBe(true);
    await expect(createLowStockDrafts(db, staff, location)).rejects.toMatchObject({ code: "forbidden" });
    const stranger = await createTestCompany(db, "Stranger");
    expect(await listLowStock(db, stranger)).toEqual([]);
    await expect(createLowStockDrafts(db, ctx, await addLocation(db, stranger))).rejects.toMatchObject({
      fieldErrors: { locationId: expect.any(String) },
    });
  });
});
