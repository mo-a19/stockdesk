"use server";

import { revalidatePath } from "next/cache";
import { adjustmentSchema, transferSchema } from "@/lib/validation/stock";
import { type ActionResult, parse, runAction } from "../action";
import { adjustStock, transferStock } from "../services/stock";

export async function saveAdjustment(form: FormData): Promise<ActionResult> {
  return runAction(async (db, ctx) => {
    await adjustStock(db, ctx, parse(adjustmentSchema, form));
    revalidatePath("/", "layout");
  });
}

export async function saveTransfer(input: unknown): Promise<ActionResult> {
  return runAction(async (db, ctx) => {
    await transferStock(db, ctx, parse(transferSchema, input));
    revalidatePath("/", "layout");
  });
}
