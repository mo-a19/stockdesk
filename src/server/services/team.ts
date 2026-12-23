import { createHash, randomBytes } from "node:crypto";
import { and, asc, desc, eq, gt, isNull, lt, or } from "drizzle-orm";
import type { Database } from "@/db";
import { invites, members, type Role, users, workspaces } from "@/db/schema";
import { can } from "@/lib/permissions";
import type { InviteInput } from "@/lib/validation/auth";
import { type Ctx, refuseInDemo, requirePermission } from "../context";
import { AppError, isUniqueViolation, notFound } from "../errors";
import type { Tx } from "./orders";

export const INVITE_DAYS = 7;
const MAX_OPEN_INVITES = 50;

const hash = (token: string) => createHash("sha256").update(token).digest("hex");
const usable = () => and(isNull(invites.usedAt), gt(invites.expiresAt, new Date()));

export async function listMembers(db: Database, ctx: Ctx) {
  requirePermission(ctx, "team.manage");
  return db
    .select({ id: members.id, userId: users.id, name: users.name, email: users.email, role: members.role, joinedAt: members.createdAt })
    .from(members)
    .innerJoin(users, eq(users.id, members.userId))
    .where(eq(members.workspaceId, ctx.workspaceId))
    .orderBy(asc(members.createdAt), asc(users.name));
}

export async function listInvites(db: Database, ctx: Ctx) {
  requirePermission(ctx, "team.manage");
  return db
    .select({
      id: invites.id,
      label: invites.label,
      role: invites.role,
      createdByName: invites.createdByName,
      expiresAt: invites.expiresAt,
    })
    .from(invites)
    .where(and(eq(invites.workspaceId, ctx.workspaceId), usable()))
    .orderBy(desc(invites.createdAt));
}

/** Returns the secret part of the link. It is shown once and can't be looked up later. */
export async function createInvite(db: Database, ctx: Ctx, input: InviteInput): Promise<string> {
  requirePermission(ctx, "team.manage");
  refuseInDemo(ctx);
  const token = randomBytes(32).toString("base64url");
  await db.transaction(async (tx) => {
    await lockTeam(tx, ctx);
    if ((await listInvites(tx, ctx)).length >= MAX_OPEN_INVITES) {
      throw new AppError("conflict", `You already have ${MAX_OPEN_INVITES} open links. Remove one first.`);
    }
    await tx.insert(invites).values({
      workspaceId: ctx.workspaceId,
      tokenHash: hash(token),
      role: input.role,
      label: input.label,
      createdByName: ctx.userName,
      expiresAt: new Date(Date.now() + INVITE_DAYS * 86_400_000),
    });
  });
  return token;
}

export async function removeInvite(db: Database, ctx: Ctx, id: string): Promise<void> {
  requirePermission(ctx, "team.manage");
  refuseInDemo(ctx);
  const removed = await db
    .delete(invites)
    .where(and(eq(invites.workspaceId, ctx.workspaceId), eq(invites.id, id), isNull(invites.usedAt)))
    .returning({ id: invites.id });
  if (removed.length === 0) throw notFound("invite link");
}

/** What a link is for, or null when it was used, removed, expired or never existed. */
export async function findInvite(db: Database, token: string): Promise<{ company: string; role: Role } | null> {
  const [row] = await db
    .select({ company: workspaces.name, role: invites.role })
    .from(invites)
    .innerJoin(workspaces, eq(workspaces.id, invites.workspaceId))
    .where(and(eq(invites.tokenHash, hash(token)), usable()));
  return row ?? null;
}

export const inviteGone = () =>
  new AppError("not_found", "This invite link doesn't work any more. Ask your admin for a new one.");

/** Adds the user to the company of the link. Two people can't use the same link. */
export async function acceptInvite(db: Database, userId: string, token: string): Promise<void> {
  try {
    await db.transaction(async (tx) => {
      const [invite] = await tx
        .update(invites)
        .set({ usedAt: new Date() })
        .where(and(eq(invites.tokenHash, hash(token)), usable()))
        .returning();
      if (!invite) throw inviteGone();
      await tx.insert(members).values({ workspaceId: invite.workspaceId, userId, role: invite.role });
    });
  } catch (error) {
    if (isUniqueViolation(error, "members_user_unique")) {
      throw new AppError("conflict", "You already belong to a company, so you can't join another one.");
    }
    throw error;
  }
}

/**
 * Team changes of one company wait for each other here. The person's own role is
 * checked again after waiting, so two admins can't remove each other at the same
 * moment: a company always keeps an admin.
 */
async function lockTeam(tx: Tx, ctx: Ctx): Promise<void> {
  await tx
    .select({ id: workspaces.id })
    .from(workspaces)
    .where(eq(workspaces.id, ctx.workspaceId))
    .for("no key update");
  const [self] = await tx
    .select({ role: members.role })
    .from(members)
    .where(and(eq(members.workspaceId, ctx.workspaceId), eq(members.userId, ctx.userId)));
  if (!self || !can(self.role, "team.manage")) {
    throw new AppError("forbidden", "You're no longer an admin of this company.");
  }
}

async function changeMember(db: Database, ctx: Ctx, memberId: string, change: (tx: Tx) => Promise<unknown>) {
  requirePermission(ctx, "team.manage");
  refuseInDemo(ctx);
  await db.transaction(async (tx) => {
    await lockTeam(tx, ctx);
    const [member] = await tx
      .select({ userId: members.userId })
      .from(members)
      .where(and(eq(members.workspaceId, ctx.workspaceId), eq(members.id, memberId)));
    if (!member) throw notFound("team member");
    if (member.userId === ctx.userId) {
      throw new AppError("conflict", "You can't change your own role or remove yourself. Ask another admin.");
    }
    await change(tx);
  });
}

const one = (ctx: Ctx, id: string) => and(eq(members.workspaceId, ctx.workspaceId), eq(members.id, id));

export async function changeRole(db: Database, ctx: Ctx, memberId: string, role: Role): Promise<void> {
  await changeMember(db, ctx, memberId, (tx) => tx.update(members).set({ role }).where(one(ctx, memberId)));
}

/** They lose access at once. Their name stays in the history. */
export async function removeMember(db: Database, ctx: Ctx, memberId: string): Promise<void> {
  await changeMember(db, ctx, memberId, (tx) => tx.delete(members).where(one(ctx, memberId)));
}

/** Tidies up links that can't be used any more. Runs with the daily reset. */
export async function deleteOldInvites(db: Database): Promise<void> {
  const monthAgo = new Date(Date.now() - 30 * 86_400_000);
  await db.delete(invites).where(or(lt(invites.expiresAt, monthAgo), lt(invites.usedAt, monthAgo)));
}
