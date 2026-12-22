import { z } from "zod";
import { stockInReasons, stockOutReasons } from "@/lib/stock";

const wholeNumber = z
  .string()
  .trim()
  .regex(/^\d{1,9}$/, "Enter a whole number.")
  .transform(Number);
const positive = wholeNumber.refine((n) => n > 0, "Enter 1 or more.");
const note = z.string().trim().max(300, "Keep the note under 300 characters.").default("");
const keysOf = <T extends Record<string, string>>(record: T) =>
  Object.keys(record) as [keyof T & string, ...(keyof T & string)[]];

const base = {
  productId: z.uuid("Choose a product."),
  locationId: z.uuid("Choose a location."),
  requestId: z.uuid(),
  note,
};

export const adjustmentSchema = z.discriminatedUnion("mode", [
  z.object({
    ...base,
    mode: z.literal("in"),
    quantity: positive,
    reason: z.enum(keysOf(stockInReasons), "Choose a reason."),
  }),
  z.object({
    ...base,
    mode: z.literal("out"),
    quantity: positive,
    reason: z.enum(keysOf(stockOutReasons), "Choose a reason."),
  }),
  z.object({
    ...base,
    mode: z.literal("count"),
    quantity: wholeNumber,
    reason: z.literal("count").default("count"),
  }),
]);

export const transferSchema = z
  .object({
    fromLocationId: z.uuid("Choose where the stock is now."),
    toLocationId: z.uuid("Choose where the stock is going."),
    requestId: z.uuid(),
    note,
    items: z
      .array(z.object({ productId: z.uuid(), quantity: z.number().int().positive().max(999_999_999) }))
      .min(1, "Enter a quantity for at least one product.")
      .max(500),
  })
  .refine((t) => t.fromLocationId !== t.toLocationId, {
    path: ["toLocationId"],
    message: "Choose a different location.",
  })
  .refine((t) => new Set(t.items.map((i) => i.productId)).size === t.items.length, {
    path: ["items"],
    message: "Each product can only be listed once.",
  });

export type AdjustmentInput = z.output<typeof adjustmentSchema>;
export type TransferInput = z.output<typeof transferSchema>;
