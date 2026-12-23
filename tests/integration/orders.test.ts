import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Database } from "@/db";
import { dayFromNow } from "@/lib/orders";
import { orderSchema } from "@/lib/validation/orders";
import type { Ctx } from "@/server/context";
import { setLocationArchived } from "@/server/services/locations";
import { changeOrderStatus, createOrder, getOrder, listOrders, updateOrder } from "@/server/services/orders";
import { setProductArchived } from "@/server/services/products";
import {
  createSupplier,
  deleteContact,
  getSupplier,
  listContacts,
  listProductSuppliers,
  listSupplierProducts,
  listSuppliers,
  removeSupplierProduct,
  saveContact,
  saveSupplierProduct,
  setSupplierArchived,
  updateSupplier,
} from "@/server/services/suppliers";
import { addTeammate, createTestCompany, createTestDb } from "../helpers/db";
import { orderInput, supplierInput } from "../helpers/orders";
import { addLocation, addProduct } from "../helpers/stock";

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
  supplier = await createSupplier(db, ctx, supplierInput({ name: "Clay Works", leadTimeDays: 10 }));
  location = await addLocation(db, ctx);
  mug = await addProduct(db, ctx, { sku: "MUG", name: "Mug" });
  bowl = await addProduct(db, ctx, { sku: "BOWL", name: "Bowl" });
});

const draft = (items: [string, number, bigint][] = [[mug, 10, 333n]]) =>
  createOrder(db, ctx, randomUUID(), orderInput(supplier, location, items));
const move = async (id: string, ...steps: ("approved" | "sent" | "cancelled")[]) => {
  for (const step of steps) {
    const { order } = await getOrder(db, ctx, id);
    await changeOrderStatus(db, ctx, id, order.version, step);
  }
};

describe("suppliers", () => {
  it("saves suppliers and refuses the same name twice", async () => {
    await expect(createSupplier(db, ctx, supplierInput({ name: "clay works" }))).rejects.toMatchObject({
      fieldErrors: { name: expect.any(String) },
    });
    await updateSupplier(db, ctx, supplier, supplierInput({ name: "Clay & Co", leadTimeDays: 5 }));
    expect(await getSupplier(db, ctx, supplier)).toMatchObject({ name: "Clay & Co", leadTimeDays: 5 });
    expect((await listSuppliers(db, ctx, { q: "clay &" })).map((s) => s.id)).toEqual([supplier]);
    expect(await listSuppliers(db, ctx, { q: "100%" })).toEqual([]);
  });

  it("keeps contacts", async () => {
    const values = { name: "Ana", jobTitle: "Sales", email: "ana@test.example", phone: "" };
    await saveContact(db, ctx, supplier, null, values);
    const [contact] = await listContacts(db, ctx, supplier);
    await saveContact(db, ctx, supplier, contact.id, { ...values, name: "Ana B" });
    expect(await listContacts(db, ctx, supplier)).toMatchObject([{ name: "Ana B" }]);
    await deleteContact(db, ctx, supplier, contact.id);
    expect(await listContacts(db, ctx, supplier)).toEqual([]);
  });

  it("has at most one preferred supplier per product", async () => {
    const other = await createSupplier(db, ctx, supplierInput({ name: "Other" }));
    const link = { productId: mug, supplierSku: "X1", costMinor: 300n };
    await saveSupplierProduct(db, ctx, supplier, { ...link, preferred: false });
    // The first supplier becomes the preferred one by itself.
    expect(await listProductSuppliers(db, ctx, mug)).toMatchObject([{ supplierId: supplier, preferred: true }]);
    await saveSupplierProduct(db, ctx, other, { ...link, costMinor: 250n, preferred: true });
    expect(await listProductSuppliers(db, ctx, mug)).toMatchObject([
      { supplierId: other, preferred: true },
      { supplierId: supplier, preferred: false },
    ]);
    await removeSupplierProduct(db, ctx, other, mug);
    expect(await listSupplierProducts(db, ctx, other)).toEqual([]);
  });
});

describe("purchase orders", () => {
  it("numbers orders one after the other in each company and adds up the total", async () => {
    const first = await draft([[mug, 3, 333n], [bowl, 2, 1050n]]);
    await draft();
    const { rows } = await listOrders(db, ctx);
    expect(rows.map((r) => r.number)).toEqual([1002, 1001]);
    expect(rows[1]).toMatchObject({ id: first, totalMinor: 3099n, status: "draft", supplierName: "Clay Works" });
    expect(await getOrder(db, ctx, first)).toMatchObject({
      totalMinor: 3099n,
      items: [{ name: "Mug", quantity: 3 }, { name: "Bowl", quantity: 2 }],
      events: [{ action: "created", userName: ctx.userName }],
    });
  });

  it("creates one order when the same form is sent twice", async () => {
    const request = randomUUID();
    const input = orderInput(supplier, location, [[mug, 1, 100n]]);
    const first = await createOrder(db, ctx, request, input);
    expect(await createOrder(db, ctx, request, input)).toBe(first);
    expect((await listOrders(db, ctx)).total).toBe(1);
  });

  it("follows the allowed order of statuses", async () => {
    const id = await draft();
    await expect(move(id, "sent")).rejects.toMatchObject({ code: "conflict" });
    await move(id, "approved");
    await expect(move(id, "approved")).rejects.toMatchObject({ code: "conflict" });
    await move(id, "sent");
    const { order, events } = await getOrder(db, ctx, id);
    expect(order).toMatchObject({ status: "sent", expectedOn: dayFromNow(10), sentAt: expect.any(Date) });
    expect(events.map((e) => e.action)).toEqual(["sent", "approved", "created"]);
    await move(id, "cancelled");
    for (const step of ["approved", "sent", "cancelled"] as const) {
      await expect(move(id, step)).rejects.toMatchObject({ code: "conflict" });
    }
  });

  it("only changes drafts, and never a version the user hasn't seen", async () => {
    const id = await draft();
    const input = orderInput(supplier, location, [[bowl, 4, 200n]]);
    await updateOrder(db, ctx, id, 1, input);
    expect(await getOrder(db, ctx, id)).toMatchObject({ totalMinor: 800n, items: [{ name: "Bowl" }] });
    await expect(updateOrder(db, ctx, id, 1, input)).rejects.toMatchObject({ code: "conflict" });
    await expect(changeOrderStatus(db, ctx, id, 1, "approved")).rejects.toMatchObject({ code: "conflict" });
    await move(id, "approved");
    await expect(updateOrder(db, ctx, id, 3, input)).rejects.toThrow("Only a draft");
  });

  it("keeps things on open orders from being archived", async () => {
    const id = await draft();
    await expect(setProductArchived(db, ctx, mug, true)).rejects.toThrow("PO-1001");
    await expect(setLocationArchived(db, ctx, location, true)).rejects.toThrow("PO-1001");
    await expect(setSupplierArchived(db, ctx, supplier, true)).rejects.toThrow("PO-1001");
    await move(id, "cancelled");
    await setProductArchived(db, ctx, mug, true);
    await setLocationArchived(db, ctx, location, true);
    await setSupplierArchived(db, ctx, supplier, true);
    await expect(draft([[bowl, 1, 1n]])).rejects.toMatchObject({ fieldErrors: { supplierId: expect.any(String) } });
  });

  it("finds orders by number, supplier and status", async () => {
    const id = await draft();
    await draft();
    await move(id, "cancelled");
    const numbers = async (filters: Parameters<typeof listOrders>[2]) =>
      (await listOrders(db, ctx, filters)).rows.map((r) => r.number);
    expect(await numbers({ q: "po-1002" })).toEqual([1002]);
    expect(await numbers({ q: "clay" })).toEqual([1002, 1001]);
    expect(await numbers({ status: "open" })).toEqual([1002]);
    expect(await numbers({ status: "cancelled" })).toEqual([1001]);
  });

  it("checks the form", () => {
    const check = (item: object, items = 1) =>
      orderSchema("USD").safeParse({
        supplierId: supplier,
        locationId: location,
        expectedOn: "",
        notes: "",
        items: Array.from({ length: items }, () => ({ productId: mug, quantity: "1", unitCostMinor: "1.25", ...item })),
      });
    expect(check({}).data).toMatchObject({ expectedOn: null, items: [{ quantity: 1, unitCostMinor: 125n }] });
    for (const bad of [{ quantity: "0" }, { quantity: "1.5" }, { quantity: "-1" }, { unitCostMinor: "1.255" }]) {
      expect(check(bad).success).toBe(false);
    }
    expect(check({}, 0).success).toBe(false);
    expect(check({}, 2).success).toBe(false);
  });
});

describe("who may do what", () => {
  it("lets staff see orders that are on their way, and nothing else", async () => {
    const staff = await addTeammate(db, ctx, "staff");
    const id = await draft();
    const input = orderInput(supplier, location, [[mug, 1, 1n]]);
    expect((await listOrders(db, staff)).total).toBe(0);
    await expect(getOrder(db, staff, id)).rejects.toMatchObject({ code: "not_found" });
    const denied = { code: "forbidden" };
    await expect(createOrder(db, staff, randomUUID(), input)).rejects.toMatchObject(denied);
    await expect(updateOrder(db, staff, id, 1, input)).rejects.toMatchObject(denied);
    await expect(changeOrderStatus(db, staff, id, 1, "approved")).rejects.toMatchObject(denied);
    await expect(listSuppliers(db, staff)).rejects.toMatchObject(denied);
    await expect(getSupplier(db, staff, supplier)).rejects.toMatchObject(denied);
    await expect(createSupplier(db, staff, supplierInput())).rejects.toMatchObject(denied);
    await expect(removeSupplierProduct(db, staff, supplier, mug)).rejects.toMatchObject(denied);
    await move(id, "approved", "sent");
    expect((await getOrder(db, staff, id)).order.status).toBe("sent");
  });

  it("keeps companies apart", async () => {
    const id = await draft();
    const stranger = await createTestCompany(db, "Stranger");
    const missing = { code: "not_found" };
    expect((await listOrders(db, stranger)).total).toBe(0);
    expect(await listSuppliers(db, stranger)).toEqual([]);
    await expect(getOrder(db, stranger, id)).rejects.toMatchObject(missing);
    await expect(getSupplier(db, stranger, supplier)).rejects.toMatchObject(missing);
    await expect(updateSupplier(db, stranger, supplier, supplierInput())).rejects.toMatchObject(missing);
    await expect(changeOrderStatus(db, stranger, id, 1, "approved")).rejects.toMatchObject(missing);
    await expect(
      saveContact(db, stranger, supplier, null, { name: "X", jobTitle: "", email: "", phone: "" }),
    ).rejects.toMatchObject(missing);
    const own = await createSupplier(db, stranger, supplierInput());
    await expect(
      saveSupplierProduct(db, stranger, own, { productId: mug, supplierSku: "", costMinor: 1n, preferred: true }),
    ).rejects.toMatchObject(missing);
    const place = await addLocation(db, stranger);
    const item = await addProduct(db, stranger);
    const create = (s: string, l: string, p: string) =>
      createOrder(db, stranger, randomUUID(), orderInput(s, l, [[p, 1, 1n]]));
    await expect(create(supplier, place, item)).rejects.toThrow();
    await expect(create(own, location, item)).rejects.toThrow();
    await expect(create(own, place, mug)).rejects.toMatchObject(missing);
    await create(own, place, item);
    expect((await listOrders(db, stranger)).rows[0].number).toBe(1001);
  });
});
