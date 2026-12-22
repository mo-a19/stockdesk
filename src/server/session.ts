import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getDb } from "@/db";
import type { Workspace } from "@/db/schema";
import { can, type Permission } from "@/lib/permissions";
import { getAuth } from "./auth";
import type { Ctx } from "./context";
import { findMembership } from "./services/workspaces";

export type SessionUser = { id: string; name: string; email: string };
export type AppSession = { ctx: Ctx; user: SessionUser; workspace: Workspace };

export const getUser = cache(async (): Promise<SessionUser | null> => {
  // Read the request first. This tells Next.js to run the page per visitor,
  // so building the app never needs a database.
  const requestHeaders = await headers();
  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: requestHeaders });
  return session ? { id: session.user.id, name: session.user.name, email: session.user.email } : null;
});

export const getSession = cache(async (): Promise<AppSession | null> => {
  const user = await getUser();
  if (!user) return null;
  const membership = await findMembership(await getDb(), user.id);
  if (!membership) return null;
  const { workspace, role } = membership;
  return {
    user,
    workspace,
    ctx: {
      workspaceId: workspace.id,
      userId: user.id,
      userName: user.name,
      role,
      isDemo: workspace.isDemo,
    },
  };
});

/** For pages: sends people to log in, or to set up a company, when needed. */
export async function requireSession(): Promise<AppSession> {
  const session = await getSession();
  if (session) return session;
  redirect((await getUser()) ? "/setup" : "/login");
}

/** For pages that only some roles may open. */
export async function requirePageAccess(permission: Permission): Promise<AppSession> {
  const session = await requireSession();
  if (!can(session.ctx.role, permission)) redirect("/no-access");
  return session;
}
