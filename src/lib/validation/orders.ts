import { z } from "zod";
import { amount } from "./products";

const text = (max: number) => z.string().trim().max(max, `Keep this under ${max.toLocaleString("en-US")} characters.`);
const email = text(200).refine((value) => value === "" || z.email().safeParse(value).success, "Enter a valid email address.");

export const MAX_QUANTITY = 1_000_000;
export const MAX_ORDER_LINES = 200;
const MAX_UNIT_COST = 10_000_000_000n;

const cost = (currency: string) =>
  amount(currency).refine((value) => value <= MAX_UNIT_COST, "This amount is too high.");

export const supplierSchema = z.object({
  name: text(120).min(1, "Enter a name."),
  email,
  phone: text(40),
  website: text(500)
    .transform((value) => value || null)
    .pipe(z.url({ protocol: /^https?$/, message: "Enter a full web address that starts with https://" }).nullable()),
  address: text(300),
  leadTimeDays: z
    .string()
    .trim()
    .regex(/^\d{0,3}$/, "Enter a number of days, up to 999.")
    .transform((value) => (value === "" ? null : Number(value))),
  notes: text(2000),
});
export type SupplierInput = z.output<typeof supplierSchema>;

export const contactSchema = z.object({
  name: text(120).min(1, "Enter a name."),
  jobTitle: text(120),
  email,
  phone: text(40),
});
export type ContactInput = z.output<typeof contactSchema>;

export const supplierProductSchema = (currency: string) =>
  z.object({
    productId: z.uuid("Choose a product."),
    supplierSku: text(60),
    costMinor: cost(currency),
    preferred: z.literal("on").optional().transform(Boolean),
  });
export type SupplierProductInput = z.output<ReturnType<typeof supplierProductSchema>>;

export const orderSchema = (currency: string) =>
  z.object({
    supplierId: z.uuid("Choose a supplier."),
    locationId: z.uuid("Choose a location."),
    expectedOn: z
      .union([z.literal(""), z.iso.date("Enter a valid date.")])
      .transform((value) => value || null),
    notes: text(1000),
    items: z
      .array(
        z.object({
          productId: z.uuid(),
          quantity: z
            .string()
            .trim()
            .regex(/^[1-9]\d{0,6}$/, "Enter a whole number, 1 or more.")
            .transform(Number)
            .refine((value) => value <= MAX_QUANTITY, "This quantity is too high."),
          unitCostMinor: cost(currency),
        }),
      )
      .min(1, "Add at least one product.")
      .max(MAX_ORDER_LINES, `An order can have up to ${MAX_ORDER_LINES} products.`)
      .refine((items) => new Set(items.map((item) => item.productId)).size === items.length, {
        message: "A product is on this order twice.",
      }),
  });
export type OrderInput = z.output<ReturnType<typeof orderSchema>>;

/** An empty box means there was no such cost. */
const extraCost = (currency: string) => z.preprocess((value) => (value === "" ? "0" : value), cost(currency));

export const receiptSchema = (currency: string) =>
  z.object({
    requestId: z.uuid(),
    version: z.int().positive(),
    shippingMinor: extraCost(currency),
    dutyMinor: extraCost(currency),
    note: text(300),
    items: z
      .array(
        z.object({
          orderItemId: z.uuid(),
          quantity: z
            .string()
            .trim()
            .regex(/^[1-9]\d{0,6}$/, "Enter a whole number, 1 or more.")
            .transform(Number),
        }),
      )
      .min(1, "Enter what arrived for at least one product.")
      .max(MAX_ORDER_LINES)
      .refine((items) => new Set(items.map((item) => item.orderItemId)).size === items.length, {
        message: "A product is on this delivery twice.",
      }),
  });
export type ReceiptInput = z.output<ReturnType<typeof receiptSchema>>;
