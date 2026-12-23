import { z } from "zod";
import { parseMoney } from "@/lib/money";

export const amount = (currency: string) =>
  z
    .string()
    .trim()
    .transform((text, ctx) => {
      const value = parseMoney(text, currency);
      if (value === null) {
        ctx.addIssue({ code: "custom", message: "Enter an amount, for example 12.50." });
        return z.NEVER;
      }
      return value;
    });

export const wholeNumber = z
  .string()
  .trim()
  .regex(/^\d{1,9}$/, "Enter a whole number, 0 or more.")
  .transform(Number);

const imageUrl = z
  .string()
  .trim()
  .max(2000)
  .transform((text) => text || null)
  .pipe(
    z
      .union([
        // The demo company's own pictures, in public/demo.
        z.string().regex(/^\/demo\/[a-z0-9-]+\.svg$/),
        z.url({ protocol: /^https?$/ }),
      ], "Enter a full web address that starts with https://")
      .nullable(),
  );

/** Rules for one product. Used by both the form and the CSV import. */
export const productSchema = (currency: string) =>
  z.object({
    sku: z.string().trim().min(1, "Enter a SKU.").max(40, "Keep the SKU under 40 characters."),
    name: z.string().trim().min(1, "Enter a name.").max(120, "Keep the name under 120 characters."),
    category: z.string().trim().max(60, "Keep the category under 60 characters."),
    description: z.string().trim().max(2000, "Keep the description under 2,000 characters."),
    priceMinor: amount(currency),
    costMinor: amount(currency),
    reorderLevel: wholeNumber,
    reorderQuantity: wholeNumber,
    imageUrl,
  });

export type ProductInput = z.output<ReturnType<typeof productSchema>>;

export const locationSchema = z.object({
  name: z.string().trim().min(1, "Enter a name.").max(60, "Keep the name under 60 characters."),
  address: z.string().trim().max(200, "Keep the address under 200 characters."),
});

export type LocationInput = z.output<typeof locationSchema>;
