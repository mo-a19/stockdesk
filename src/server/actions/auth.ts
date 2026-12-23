"use server";

import { APIError } from "better-auth/api";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { type Database, getDb } from "@/db";
import { DEMO_PASSWORD, demoUsers } from "@/lib/demo";
import { createWorkspaceSchema, joinSchema, signInSchema, signUpSchema } from "@/lib/validation/auth";
import { type ActionResult, parse, toResult } from "../action";
import { getAuth } from "../auth";
import { AppError } from "../errors";
import { clearRateLimit, hitRateLimit } from "../rate-limit";
import { acceptInvite, findInvite, inviteGone } from "../services/team";
import { createWorkspace } from "../services/workspaces";
import { getUser } from "../session";

const MINUTE = 60;
const inviteToken = z.string().min(1).max(100);

async function clientIp(): Promise<string> {
  const h = await headers();
  // On Vercel these headers are set by the platform and can't be faked by visitors.
  return h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
}

export async function signIn(form: FormData): Promise<ActionResult> {
  const result = await toResult(async () => {
    const input = parse(signInSchema, form);
    const db = await getDb();
    const ip = await clientIp();
    const accountKey = `sign-in:account:${ip}:${input.email}`;
    await hitRateLimit(db, { key: `sign-in:ip:${ip}`, max: 30, windowSeconds: 15 * MINUTE });
    await hitRateLimit(db, { key: accountKey, max: 5, windowSeconds: 15 * MINUTE });
    const auth = await getAuth();
    try {
      await auth.api.signInEmail({ body: input, headers: await headers() });
    } catch (error) {
      // The same message for both cases, so nobody can find out who has an account.
      if (error instanceof APIError) throw new AppError("invalid", "That email and password don't match.");
      throw error;
    }
    await clearRateLimit(db, accountKey);
  });
  if (!result.ok) return result;
  redirect("/dashboard");
}

async function limitSignUps(db: Database): Promise<void> {
  await hitRateLimit(db, { key: `sign-up:ip:${await clientIp()}`, max: 10, windowSeconds: 60 * MINUTE });
}

async function createLogin(input: { name: string; email: string; password: string }): Promise<string> {
  const auth = await getAuth();
  try {
    const created = await auth.api.signUpEmail({
      body: { name: input.name, email: input.email, password: input.password },
      headers: await headers(),
    });
    return created.user.id;
  } catch (error) {
    if (error instanceof APIError) {
      throw new AppError("conflict", "Please check the highlighted fields.", {
        email: "This email already has an account. Try logging in.",
      });
    }
    throw error;
  }
}

export async function signUp(form: FormData): Promise<ActionResult> {
  const result = await toResult(async () => {
    const input = parse(signUpSchema, form);
    const db = await getDb();
    await limitSignUps(db);
    // If the second step fails, the user is sent to /setup at the next page and can finish there.
    await createWorkspace(db, { userId: await createLogin(input), companyName: input.companyName });
  });
  if (!result.ok) return result;
  redirect("/dashboard");
}

/** Creates a login for someone who opened an invite link, and adds them to that company. */
export async function signUpWithInvite(token: string, form: FormData): Promise<ActionResult> {
  const result = await toResult(async () => {
    const input = parse(joinSchema, form);
    const secret = parse(inviteToken, token);
    const db = await getDb();
    await limitSignUps(db);
    // Checked first, so an old link doesn't leave a login behind.
    if (!(await findInvite(db, secret))) throw inviteGone();
    await acceptInvite(db, await createLogin(input), secret);
  });
  if (!result.ok) return result;
  redirect("/dashboard");
}

/** For someone who is logged in but doesn't belong to a company. */
export async function joinWithInvite(token: string): Promise<ActionResult> {
  const user = await getUser();
  if (!user) redirect("/login");
  const result = await toResult(async () => {
    await acceptInvite(await getDb(), user.id, parse(inviteToken, token));
  });
  if (!result.ok) return result;
  redirect("/dashboard");
}

export async function signInToDemo(form: FormData): Promise<ActionResult> {
  const result = await toResult(async () => {
    const user = demoUsers.find((u) => u.role === form.get("role")) ?? demoUsers[0];
    const db = await getDb();
    await hitRateLimit(db, {
      key: `demo:ip:${await clientIp()}`,
      max: 30,
      windowSeconds: 10 * MINUTE,
    });
    const auth = await getAuth();
    try {
      await auth.api.signInEmail({
        body: { email: user.email, password: DEMO_PASSWORD },
        headers: await headers(),
      });
    } catch (error) {
      if (error instanceof APIError) {
        throw new AppError("not_found", "The demo isn't ready yet. Run `npm run db:seed` to create it.");
      }
      throw error;
    }
  });
  if (!result.ok) return result;
  redirect("/dashboard");
}

export async function setUpWorkspace(form: FormData): Promise<ActionResult> {
  const user = await getUser();
  if (!user) redirect("/login");
  const result = await toResult(async () => {
    const input = parse(createWorkspaceSchema, form);
    await createWorkspace(await getDb(), { userId: user.id, companyName: input.companyName });
  });
  if (!result.ok) return result;
  redirect("/dashboard");
}

export async function signOut(): Promise<void> {
  const auth = await getAuth();
  await auth.api.signOut({ headers: await headers() }).catch(() => undefined);
  redirect("/login");
}
