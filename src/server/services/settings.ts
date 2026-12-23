import { eq } from "drizzle-orm";
import type { Database } from "@/db";
import { products, users, workspaces } from "@/db/schema";
import type { CompanyInput } from "@/lib/validation/auth";
import { type Ctx, refuseInDemo, requirePermission } from "../context";
import { AppError } from "../errors";

/**
 * Every price is saved in the smallest unit of the currency, so the currency
 * can only change while there are no products. (Orders need products first.)
 */
export async function canChangeCurrency(db: Database, ctx: Ctx): Promise<boolean> {
  requirePermission(ctx, "settings.manage");
  const [product] = await db
    .select({ id: products.id })
    .from(products)
    .where(eq(products.workspaceId, ctx.workspaceId))
    .limit(1);
  return !product;
}

export async function updateCompany(db: Database, ctx: Ctx, input: CompanyInput): Promise<void> {
  requirePermission(ctx, "settings.manage");
  await db.transaction(async (tx) => {
    // New products wait for this lock, because they point to the company.
    const [workspace] = await tx
      .select({ currency: workspaces.currency })
      .from(workspaces)
      .where(eq(workspaces.id, ctx.workspaceId))
      .for("update");
    if (input.currency && input.currency !== workspace.currency && !(await canChangeCurrency(tx, ctx))) {
      throw new AppError("conflict", "The currency can't change once you have products.", {
        currency: "You already have products with prices.",
      });
    }
    await tx.update(workspaces).set(input).where(eq(workspaces.id, ctx.workspaceId));
  });
}

/** Deletes the company with everything in it. The logins stay, without a company. */
export async function deleteCompany(db: Database, ctx: Ctx, typedName: string): Promise<void> {
  requirePermission(ctx, "settings.manage");
  refuseInDemo(ctx);
  await db.transaction(async (tx) => {
    const [workspace] = await tx
      .select({ name: workspaces.name })
      .from(workspaces)
      .where(eq(workspaces.id, ctx.workspaceId))
      .for("update");
    if (typedName.trim() !== workspace.name) {
      throw new AppError("invalid", "Please check the highlighted fields.", {
        confirmName: `Type "${workspace.name}" to confirm.`,
      });
    }
    await tx.delete(workspaces).where(eq(workspaces.id, ctx.workspaceId));
  });
}

export async function changeOwnName(db: Database, ctx: Ctx, name: string): Promise<void> {
  refuseInDemo(ctx);
  await db.update(users).set({ name }).where(eq(users.id, ctx.userId));
}
