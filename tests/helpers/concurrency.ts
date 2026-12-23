import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Database } from "@/db";
import type { Ctx } from "@/server/context";
import { hitRateLimit } from "@/server/rate-limit";
import { changeOrderStatus, createOrder, getOrder, listOrders } from "@/server/services/orders";
import { receiveOrder } from "@/server/services/receiving";
import { createLowStockDrafts } from "@/server/services/reorder";
import { acceptInvite, createInvite, listMembers, removeMember } from "@/server/services/team";
import { setProductArchived } from "@/server/services/products";
import { adjustStock, transferStock } from "@/server/services/stock";
import { createSupplier, saveSupplierProduct } from "@/server/services/suppliers";
import { addTeammate, createTestCompany, createTestUser } from "./db";
import { orderInput, supplierInput } from "./orders";
import { startPostgres } from "./postgres";
import { addLocation, addProduct, adjustment, readStock } from "./stock";

/** Runs against a real Postgres server with ten connections working at once. */
export function concurrencyTests(driver: "postgres" | "neon") {
  let db: Database;
  let stop: () => Promise<void>;
  let ctx: Ctx;
  let product: string;
  let shop: string;
  let store: string;

  beforeAll(async () => ({ db, stop } = await startPostgres(driver)), 120_000);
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

    it("gives every new order its own number, and repeated forms only one", async () => {
      const supplier = await createSupplier(db, ctx, supplierInput());
      const input = orderInput(supplier, shop, [[product, 1, 100n]]);
      const same = randomUUID();
      const results = await times(20, (i) => createOrder(db, ctx, i % 2 ? same : randomUUID(), input));
      expect(succeeded(results)).toBe(20);
      const { rows } = await listOrders(db, ctx, { pageSize: 50 });
      expect(rows.map((r) => r.number)).toEqual(Array.from({ length: 11 }, (_, i) => 1011 - i));
    });

    it("approves or cancels an order, never both", async () => {
      const supplier = await createSupplier(db, ctx, supplierInput());
      const id = await createOrder(db, ctx, randomUUID(), orderInput(supplier, shop, [[product, 1, 100n]]));
      const results = await times(10, (i) => changeOrderStatus(db, ctx, id, 1, i % 2 ? "approved" : "cancelled"));
      expect(succeeded(results)).toBe(1);
      expect((await getOrder(db, ctx, id)).events).toHaveLength(2);
    });

    it("adds a delivery once when the form is sent many times at once", async () => {
      const supplier = await createSupplier(db, ctx, supplierInput());
      const other = await addProduct(db, ctx);
      const lines: [string, number, bigint][] = [[product, 10, 100n], [other, 10, 100n]];
      const id = await createOrder(db, ctx, randomUUID(), orderInput(supplier, shop, lines));
      await changeOrderStatus(db, ctx, id, 1, "approved");
      await changeOrderStatus(db, ctx, id, 2, "sent");
      const { items } = await getOrder(db, ctx, id);
      const form = {
        requestId: randomUUID(),
        version: 3,
        shippingMinor: 101n,
        dutyMinor: 0n,
        note: "",
        items: items.map((item) => ({ orderItemId: item.id, quantity: 6 })),
      };
      const [results, sales] = await Promise.all([
        // Half are the same form again, half are other people entering the same delivery.
        times(10, (i) => receiveOrder(db, ctx, id, i % 2 ? form : { ...form, requestId: randomUUID() })),
        times(10, () => adjustStock(db, ctx, adjustment("in", product, shop, 1))),
      ]);
      expect(succeeded(results)).toBeGreaterThanOrEqual(1);
      expect(succeeded(sales)).toBe(10);
      expect((await readStock(db, product)).total).toBe(16);
      expect(await readStock(db, other)).toMatchObject({ total: 6, history: { length: 1 } });
      expect((await getOrder(db, ctx, id)).order).toMatchObject({ status: "partly_received", version: 4 });
    });

    it("creates low-stock drafts once when the button is pressed many times", async () => {
      const supplier = await createSupplier(db, ctx, supplierInput());
      await saveSupplierProduct(db, ctx, supplier, { productId: product, supplierSku: "", costMinor: 1n, preferred: true });
      const results = await times(8, () => createLowStockDrafts(db, ctx, shop));
      expect(succeeded(results)).toBe(1);
      expect((await listOrders(db, ctx)).total).toBe(1);
    });

    it("keeps one admin when two admins remove each other, and lets one person use a link", async () => {
      const other = await addTeammate(db, ctx, "admin");
      const team = await listMembers(db, ctx);
      const memberId = (who: Ctx) => team.find((m) => m.userId === who.userId)?.id ?? "";
      const removals = await Promise.allSettled([
        removeMember(db, ctx, memberId(other)),
        removeMember(db, other, memberId(ctx)),
      ]);
      expect(succeeded(removals)).toBe(1);
      const admin = removals[0].status === "fulfilled" ? ctx : other;
      expect(await listMembers(db, admin)).toHaveLength(1);

      const token = await createInvite(db, admin, { label: "Link", role: "staff" });
      const people = [];
      for (let i = 0; i < 6; i++) people.push(await createTestUser(db));
      expect(succeeded(await Promise.allSettled(people.map((p) => acceptInvite(db, p.id, token))))).toBe(1);
      expect(await listMembers(db, admin)).toHaveLength(2);
    });

    it("keeps working after the database closes unused connections", async () => {
      await times(5, () => db.execute(sql`select pg_sleep(0.05)`));
      await db.execute(sql`select pg_terminate_backend(pid) from pg_stat_activity
        where backend_type = 'client backend' and pid <> pg_backend_pid()`);
      await new Promise((resolve) => setTimeout(resolve, 200));
      expect(succeeded(await times(10, () => adjustStock(db, ctx, adjustment("in", product, shop, 1))))).toBe(10);
    });
  });
}
