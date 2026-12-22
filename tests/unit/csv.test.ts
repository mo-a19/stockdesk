import { describe, expect, it } from "vitest";
import type { Product } from "@/db/schema";
import { checkProductRow, productsToCsv, readProductCsv } from "@/lib/csv";

const product = {
  sku: "A-1",
  name: "=cmd()",
  category: "Tools, small",
  description: 'Says "hi"',
  priceMinor: 1250n,
  costMinor: 500n,
  reorderLevel: 5,
  reorderQuantity: 10,
  imageUrl: null,
  totalQuantity: 3,
  stockValueMinor: 1500n,
} as Product;

describe("product CSV", () => {
  it("keeps the row number a spreadsheet would show", () => {
    const file = readProductCsv("SKU,Name\nA,One\n\nB,Two\n");
    expect(file.rows?.map((r) => [r.row, r.sku])).toEqual([[2, "A"], [4, "B"]]);
  });

  it("explains files it can't use", () => {
    expect(readProductCsv("name\nX").problem).toMatch(/sku/);
    expect(readProductCsv("sku,name\n").problem).toMatch(/no products/);
    expect(readProductCsv("sku,sku\nA,B").problem).toMatch(/twice/);
  });

  it("reports every problem in a row", () => {
    const [row] = readProductCsv("sku,name,price,reorder_level\nA,,abc,-1").rows!;
    expect(checkProductRow(row, undefined, "USD").errors).toEqual([
      "Name: Enter a name.",
      "Price: Enter an amount, for example 12.50.",
      "Reorder level: Enter a whole number, 0 or more.",
    ]);
  });

  it("keeps current values when cells are empty", () => {
    const [row] = readProductCsv("sku,name,price\nA-1,,20").rows!;
    expect(checkProductRow(row, product, "USD").input).toMatchObject({
      name: "=cmd()",
      priceMinor: 2000n,
      costMinor: 500n,
      reorderLevel: 5,
    });
  });

  it("makes formulas harmless in exports, and reads its own exports back", () => {
    const csv = productsToCsv([product], "USD");
    expect(csv).toContain("'=cmd()");
    const [row] = readProductCsv(csv).rows!;
    expect(checkProductRow(row, undefined, "USD").input).toEqual({
      sku: "A-1",
      name: "=cmd()",
      category: "Tools, small",
      description: 'Says "hi"',
      priceMinor: 1250n,
      costMinor: 500n,
      reorderLevel: 5,
      reorderQuantity: 10,
      imageUrl: null,
    });
  });
});
