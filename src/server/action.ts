import "server-only";
import type { z } from "zod";
import { type Database, getDb } from "@/db";
import type { Ctx } from "./context";
import { AppError, type FieldErrors } from "./errors";
import { getSession } from "./session";

export type ActionResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; error: string; fieldErrors?: FieldErrors };

/** Turns expected errors into a message for the form. Hides the details of unexpected ones. */
export async function toResult<T>(work: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await work() };
  } catch (error) {
    if (error instanceof AppError) {
      return { ok: false, error: error.message, fieldErrors: error.fieldErrors };
    }
    console.error(error);
    return { ok: false, error: "Something went wrong on our side. Nothing was saved. Please try again." };
  }
}

export function parse<S extends z.ZodType>(schema: S, input: unknown): z.output<S> {
  const result = schema.safeParse(input instanceof FormData ? Object.fromEntries(input) : input);
  if (result.success) return result.data;
  const fieldErrors: FieldErrors = {};
  for (const issue of result.error.issues) {
    fieldErrors[issue.path.join(".")] ??= issue.message;
  }
  throw new AppError("invalid", "Please check the highlighted fields.", fieldErrors);
}

/** Runs a server action for the logged-in user, limited to their own workspace. */
export async function runAction<T>(work: (db: Database, ctx: Ctx) => Promise<T>): Promise<ActionResult<T>> {
  return toResult(async () => {
    const session = await getSession();
    if (!session) throw new AppError("unauthenticated", "You're logged out. Please log in again.");
    return work(await getDb(), session.ctx);
  });
}
