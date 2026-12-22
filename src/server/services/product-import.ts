import { and, eq } from "drizzle-orm";
import type { Database } from "@/db";
import { type Product, products } from "@/db/schema";
import { checkProductRow, readProductCsv } from "@/lib/csv";
import type { ProductInput } from "@/lib/validation/products";
import { type Ctx, requirePermission } from "../context";
import { AppError, isUniqueViolation } from "../errors";

export type ImportRow = {
  row: number;
  sku: string;
  name: string;
  result: "new" | "update" | "error";
  errors: string[];
};

type Plan = { report: ImportRow[]; ready: { existing?: Product; input: ProductInput }[] };

async function planImport(db: Database, ctx: Ctx, currency: string, text: string): Promise<Plan> {
  const file = readProductCsv(text);
  if (file.problem !== undefined) throw new AppError("invalid", file.problem);

  const current = await db.select().from(products).where(eq(products.workspaceId, ctx.workspaceId));
  const bySku = new Map(current.map((product) => [product.sku.toLowerCase(), product]));
  const firstRow = new Map<string, number>();
  const plan: Plan = { report: [], ready: [] };

  for (const row of file.rows) {
    const key = row.sku.toLowerCase();
    const existing = key ? bySku.get(key) : undefined;
    const checked = checkProductRow(row, existing, currency);
    const errors = [...(checked.errors ?? [])];
    if (key && firstRow.has(key)) errors.push(`SKU: Already used in row ${firstRow.get(key)}.`);
    else if (key) firstRow.set(key, row.row);
    if (existing?.archivedAt) errors.push("This product is archived. Restore it first.");

    const name = row.name || existing?.name || "";
    if (errors.length > 0 || !checked.input) {
      plan.report.push({ row: row.row, sku: row.sku, name, result: "error", errors });
    } else {
      plan.report.push({ row: row.row, sku: row.sku, name, result: existing ? "update" : "new", errors: [] });
      plan.ready.push({ existing, input: checked.input });
    }
  }
  return plan;
}

/** Checks a file and reports every row, without saving anything. */
export async function previewImport(db: Database, ctx: Ctx, currency: string, text: string): Promise<ImportRow[]> {
  requirePermission(ctx, "products.manage");
  return (await planImport(db, ctx, currency, text)).report;
}

/** Saves the rows without errors, all together. Stock quantities never change here. */
export async function runImport(
  db: Database,
  ctx: Ctx,
  currency: string,
  text: string,
): Promise<{ created: number; updated: number; skipped: ImportRow[] }> {
  requirePermission(ctx, "products.manage");
  try {
    return await db.transaction(async (tx) => {
      const plan = await planImport(tx, ctx, currency, text);
      if (plan.ready.length === 0) {
        throw new AppError("invalid", "None of the rows can be imported. Fix the errors and try again.");
      }
      const created = plan.ready.filter((row) => !row.existing);
      if (created.length > 0) {
        await tx
          .insert(products)
          .values(created.map(({ input }) => ({ ...input, workspaceId: ctx.workspaceId })));
      }
      for (const { existing, input } of plan.ready) {
        if (!existing) continue;
        await tx
          .update(products)
          .set(input)
          .where(and(eq(products.workspaceId, ctx.workspaceId), eq(products.id, existing.id)));
      }
      return {
        created: created.length,
        updated: plan.ready.length - created.length,
        skipped: plan.report.filter((row) => row.result === "error"),
      };
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new AppError("conflict", "Someone just added one of these SKUs. Check the file again.");
    }
    throw error;
  }
}
