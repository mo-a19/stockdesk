"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { locationSchema, productSchema } from "@/lib/validation/products";
import { type ActionResult, parse, runAction } from "../action";
import { AppError } from "../errors";
import * as locations from "../services/locations";
import { type ImportRow, previewImport, runImport } from "../services/product-import";
import * as products from "../services/products";
import { getSession } from "../session";

const id = z.uuid();
// Stock numbers appear on nearly every page, so refresh them all.
const refresh = () => revalidatePath("/", "layout");

async function currency(): Promise<string> {
  return (await getSession())?.workspace.currency ?? "USD";
}

export async function saveProduct(productId: string | null, form: FormData): Promise<ActionResult<{ id: string }>> {
  const unit = await currency();
  return runAction(async (db, ctx) => {
    const input = parse(productSchema(unit), form);
    let saved: string;
    if (productId === null) {
      saved = await products.createProduct(db, ctx, input);
    } else {
      saved = parse(id, productId);
      await products.updateProduct(db, ctx, saved, input);
    }
    refresh();
    return { id: saved };
  });
}

export async function archiveProduct(productId: string, archived: boolean): Promise<ActionResult> {
  return runAction(async (db, ctx) => {
    await products.setProductArchived(db, ctx, parse(id, productId), parse(z.boolean(), archived));
    refresh();
  });
}

export async function saveLocation(locationId: string | null, form: FormData): Promise<ActionResult> {
  return runAction(async (db, ctx) => {
    const input = parse(locationSchema, form);
    if (locationId === null) await locations.createLocation(db, ctx, input);
    else await locations.updateLocation(db, ctx, parse(id, locationId), input);
    refresh();
  });
}

export async function archiveLocation(locationId: string, archived: boolean): Promise<ActionResult> {
  return runAction(async (db, ctx) => {
    await locations.setLocationArchived(db, ctx, parse(id, locationId), parse(z.boolean(), archived));
    refresh();
  });
}

const csvText = z.string().max(900_000);

function checkCsv(text: string): string {
  const result = csvText.safeParse(text);
  if (!result.success) throw new AppError("invalid", "The file is too large. Split it into smaller files.");
  return result.data;
}

export async function checkImport(text: string): Promise<ActionResult<ImportRow[]>> {
  const unit = await currency();
  return runAction((db, ctx) => previewImport(db, ctx, unit, checkCsv(text)));
}

export async function importProducts(
  text: string,
): Promise<ActionResult<{ created: number; updated: number; skipped: ImportRow[] }>> {
  const unit = await currency();
  return runAction(async (db, ctx) => {
    const result = await runImport(db, ctx, unit, checkCsv(text));
    refresh();
    return result;
  });
}
