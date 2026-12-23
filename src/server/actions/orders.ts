"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { contactSchema, orderSchema, receiptSchema, supplierProductSchema, supplierSchema } from "@/lib/validation/orders";
import { type ActionResult, parse, runAction } from "../action";
import * as orders from "../services/orders";
import * as receiving from "../services/receiving";
import * as reorder from "../services/reorder";
import * as suppliers from "../services/suppliers";
import { getSession } from "../session";

const id = z.uuid();
const version = z.int().positive();
const refresh = () => revalidatePath("/", "layout");

async function currency(): Promise<string> {
  return (await getSession())?.workspace.currency ?? "USD";
}

export async function saveSupplier(supplierId: string | null, form: FormData): Promise<ActionResult<{ id: string }>> {
  return runAction(async (db, ctx) => {
    const input = parse(supplierSchema, form);
    let saved: string;
    if (supplierId === null) {
      saved = await suppliers.createSupplier(db, ctx, input);
    } else {
      saved = parse(id, supplierId);
      await suppliers.updateSupplier(db, ctx, saved, input);
    }
    refresh();
    return { id: saved };
  });
}

export async function archiveSupplier(supplierId: string, archived: boolean): Promise<ActionResult> {
  return runAction(async (db, ctx) => {
    await suppliers.setSupplierArchived(db, ctx, parse(id, supplierId), parse(z.boolean(), archived));
    refresh();
  });
}

export async function saveContact(
  supplierId: string,
  contactId: string | null,
  form: FormData,
): Promise<ActionResult> {
  return runAction(async (db, ctx) => {
    const input = parse(contactSchema, form);
    await suppliers.saveContact(db, ctx, parse(id, supplierId), parse(id.nullable(), contactId), input);
    refresh();
  });
}

export async function removeContact(supplierId: string, contactId: string): Promise<ActionResult> {
  return runAction(async (db, ctx) => {
    await suppliers.deleteContact(db, ctx, parse(id, supplierId), parse(id, contactId));
    refresh();
  });
}

export async function saveSupplierProduct(supplierId: string, form: FormData): Promise<ActionResult> {
  const unit = await currency();
  return runAction(async (db, ctx) => {
    const input = parse(supplierProductSchema(unit), form);
    await suppliers.saveSupplierProduct(db, ctx, parse(id, supplierId), input);
    refresh();
  });
}

export async function removeSupplierProduct(supplierId: string, productId: string): Promise<ActionResult> {
  return runAction(async (db, ctx) => {
    await suppliers.removeSupplierProduct(db, ctx, parse(id, supplierId), parse(id, productId));
    refresh();
  });
}

/** `target` is the order being edited, or a new request id for a new order. */
export async function saveOrder(
  target: { orderId: string; version: number } | { requestId: string },
  input: unknown,
): Promise<ActionResult<{ id: string }>> {
  const unit = await currency();
  return runAction(async (db, ctx) => {
    const where = parse(z.union([z.object({ orderId: id, version }), z.object({ requestId: id })]), target);
    const values = parse(orderSchema(unit), input);
    let saved: string;
    if ("orderId" in where) {
      saved = where.orderId;
      await orders.updateOrder(db, ctx, saved, where.version, values);
    } else {
      saved = await orders.createOrder(db, ctx, where.requestId, values);
    }
    refresh();
    return { id: saved };
  });
}

export async function changeOrderStatus(orderId: string, seen: number, status: string): Promise<ActionResult> {
  return runAction(async (db, ctx) => {
    await orders.changeOrderStatus(
      db,
      ctx,
      parse(id, orderId),
      parse(version, seen),
      parse(z.enum(["approved", "sent", "cancelled"]), status),
    );
    refresh();
  });
}

export async function receiveOrder(orderId: string, input: unknown): Promise<ActionResult> {
  const unit = await currency();
  return runAction(async (db, ctx) => {
    await receiving.receiveOrder(db, ctx, parse(id, orderId), parse(receiptSchema(unit), input));
    refresh();
  });
}

export async function createLowStockDrafts(form: FormData): Promise<ActionResult<{ created: number }>> {
  return runAction(async (db, ctx) => {
    const { locationId } = parse(z.object({ locationId: z.uuid("Choose a location.") }), form);
    const created = await reorder.createLowStockDrafts(db, ctx, locationId);
    refresh();
    return { created };
  });
}
