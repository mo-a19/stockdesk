"use server";

import { APIError } from "better-auth/api";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { companySchema, inviteSchema, nameSchema, passwordSchema } from "@/lib/validation/auth";
import { type ActionResult, parse, runAction } from "../action";
import { getAuth } from "../auth";
import { refuseInDemo } from "../context";
import { AppError } from "../errors";
import { clearRateLimit, hitRateLimit } from "../rate-limit";
import * as settings from "../services/settings";
import * as team from "../services/team";

const id = z.uuid();
const role = z.enum(["admin", "manager", "staff"]);
const refresh = () => revalidatePath("/", "layout");

export async function createInvite(form: FormData): Promise<ActionResult<{ token: string }>> {
  return runAction(async (db, ctx) => {
    const token = await team.createInvite(db, ctx, parse(inviteSchema, form));
    refresh();
    return { token };
  });
}

export async function removeInvite(inviteId: string): Promise<ActionResult> {
  return runAction(async (db, ctx) => {
    await team.removeInvite(db, ctx, parse(id, inviteId));
    refresh();
  });
}

export async function changeRole(memberId: string, newRole: string): Promise<ActionResult> {
  return runAction(async (db, ctx) => {
    await team.changeRole(db, ctx, parse(id, memberId), parse(role, newRole));
    refresh();
  });
}

export async function removeMember(memberId: string): Promise<ActionResult> {
  return runAction(async (db, ctx) => {
    await team.removeMember(db, ctx, parse(id, memberId));
    refresh();
  });
}

export async function saveCompany(form: FormData): Promise<ActionResult> {
  return runAction(async (db, ctx) => {
    await settings.updateCompany(db, ctx, parse(companySchema, form));
    refresh();
  });
}

export async function deleteCompany(form: FormData): Promise<ActionResult> {
  const result = await runAction(async (db, ctx) => {
    const { confirmName } = parse(z.object({ confirmName: z.string().max(200) }), form);
    await settings.deleteCompany(db, ctx, confirmName);
    refresh();
  });
  if (!result.ok) return result;
  redirect("/setup");
}

export async function saveName(form: FormData): Promise<ActionResult> {
  return runAction(async (db, ctx) => {
    await settings.changeOwnName(db, ctx, parse(nameSchema, form).name);
    refresh();
  });
}

/** Logs out every other device. */
export async function changePassword(form: FormData): Promise<ActionResult> {
  return runAction(async (db, ctx) => {
    refuseInDemo(ctx);
    const input = parse(passwordSchema, form);
    const key = `password:${ctx.userId}`;
    await hitRateLimit(db, { key, max: 5, windowSeconds: 15 * 60 });
    const auth = await getAuth();
    try {
      await auth.api.changePassword({ body: { ...input, revokeOtherSessions: true }, headers: await headers() });
    } catch (error) {
      if (error instanceof APIError) {
        throw new AppError("invalid", "Please check the highlighted fields.", {
          currentPassword: "That isn't your current password.",
        });
      }
      throw error;
    }
    await clearRateLimit(db, key);
  });
}
