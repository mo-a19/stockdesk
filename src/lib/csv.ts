import Papa from "papaparse";
import type { Product } from "@/db/schema";
import { moneyInput } from "./money";
import { type ProductInput, productSchema } from "./validation/products";

const columns = {
  sku: "SKU",
  name: "Name",
  category: "Category",
  description: "Description",
  price: "Price",
  cost: "Usual cost",
  reorder_level: "Reorder level",
  reorder_quantity: "Reorder quantity",
  image_url: "Image URL",
} as const;

type Column = keyof typeof columns;

const fieldToColumn: Record<keyof ProductInput, Column> = {
  sku: "sku",
  name: "name",
  category: "category",
  description: "description",
  priceMinor: "price",
  costMinor: "cost",
  reorderLevel: "reorder_level",
  reorderQuantity: "reorder_quantity",
  imageUrl: "image_url",
};

export const MAX_IMPORT_ROWS = 2000;

/**
 * Spreadsheet programs can run text that starts with these characters as a
 * formula, so exports put a quote in front of it. Imports take it off again.
 */
const escapeFormula = (text: string) => (/^[=+\-@\t\r]/.test(text) ? `'${text}` : text);
const unescapeFormula = (text: string) => (/^'[=+\-@\t\r]/.test(text) ? text.slice(1) : text);

export function toCsv(headers: string[], rows: string[][]): string {
  const safe = [headers, ...rows].map((row) => row.map(escapeFormula));
  // The first character tells Excel that the file is UTF-8.
  return `\uFEFF${Papa.unparse(safe, { newline: "\r\n" })}\r\n`;
}

export function productsToCsv(products: Product[], currency: string): string {
  return toCsv(
    [...Object.keys(columns), "quantity_in_stock", "stock_value"],
    products.map((p) => [
      p.sku,
      p.name,
      p.category,
      p.description,
      moneyInput(p.priceMinor, currency),
      moneyInput(p.costMinor, currency),
      String(p.reorderLevel),
      String(p.reorderQuantity),
      p.imageUrl ?? "",
      String(p.totalQuantity),
      moneyInput(p.stockValueMinor, currency),
    ]),
  );
}

export const csvTemplate = () =>
  toCsv(Object.keys(columns), [
    ["MUG-001", "Stoneware mug, blue", "Kitchen", "Holds 350 ml", "14.00", "5.25", "20", "48", ""],
  ]);

export type CsvRow = {
  /** Row number as shown in a spreadsheet. The header is row 1. */
  row: number;
  sku: string;
  name: string;
  /** Only the cells that were filled in. */
  cells: Partial<Record<Column, string>>;
};

export type CsvFile = { rows: CsvRow[]; problem?: undefined } | { rows?: undefined; problem: string };

export function readProductCsv(text: string): CsvFile {
  const { data, errors } = Papa.parse<string[]>(text.replace(/^\uFEFF/, ""), { skipEmptyLines: false });
  if (errors.some((e) => e.type === "Quotes")) {
    return { problem: "The file has a quotation mark in the wrong place, so it can't be read." };
  }
  const header = (data[0] ?? []).map((cell) => cell.trim().toLowerCase().replaceAll(/[\s-]+/g, "_"));
  if (!header.includes("sku")) {
    return { problem: "The first row must have column names, and one of them must be sku." };
  }
  const repeated = header.find((name, i) => name in columns && header.indexOf(name) !== i);
  if (repeated) return { problem: `The column ${repeated} is in the file twice.` };

  const rows: CsvRow[] = [];
  for (const [index, line] of data.entries()) {
    if (index === 0 || line.every((cell) => !cell.trim())) continue;
    const cells: CsvRow["cells"] = {};
    for (const [i, name] of header.entries()) {
      const value = unescapeFormula(line[i]?.trim() ?? "");
      if (name in columns && value) cells[name as Column] = value;
    }
    rows.push({ row: index + 1, sku: cells.sku ?? "", name: cells.name ?? "", cells });
  }
  if (rows.length === 0) return { problem: "The file has no products in it." };
  if (rows.length > MAX_IMPORT_ROWS) {
    return { problem: `The file has ${rows.length} rows. Import ${MAX_IMPORT_ROWS} or fewer at a time.` };
  }
  return { rows };
}

/**
 * Checks one row. For a product that already exists, empty cells keep the
 * current value. For a new product they become 0 or empty.
 */
export function checkProductRow(
  row: CsvRow,
  existing: Product | undefined,
  currency: string,
): { input: ProductInput; errors?: undefined } | { input?: undefined; errors: string[] } {
  const { cells } = row;
  const zero = moneyInput(BigInt(0), currency);
  const result = productSchema(currency).safeParse({
    sku: cells.sku ?? "",
    name: cells.name ?? existing?.name ?? "",
    category: cells.category ?? existing?.category ?? "",
    description: cells.description ?? existing?.description ?? "",
    priceMinor: cells.price ?? (existing ? moneyInput(existing.priceMinor, currency) : zero),
    costMinor: cells.cost ?? (existing ? moneyInput(existing.costMinor, currency) : zero),
    reorderLevel: cells.reorder_level ?? String(existing?.reorderLevel ?? 0),
    reorderQuantity: cells.reorder_quantity ?? String(existing?.reorderQuantity ?? 0),
    imageUrl: cells.image_url ?? existing?.imageUrl ?? "",
  });
  if (result.success) return { input: result.data };
  return {
    errors: result.error.issues.map((issue) => {
      const column = fieldToColumn[issue.path[0] as keyof ProductInput];
      return `${columns[column]}: ${issue.message}`;
    }),
  };
}
