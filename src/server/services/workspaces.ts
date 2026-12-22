import { eq } from "drizzle-orm";
import type { Database } from "@/db";
import { members, type Role, type Workspace, workspaces } from "@/db/schema";
import { AppError, isUniqueViolation } from "../errors";

export async function findMembership(
  db: Database,
  userId: string,
): Promise<{ workspace: Workspace; role: Role } | null> {
  const [row] = await db
    .select({ workspace: workspaces, role: members.role })
    .from(members)
    .innerJoin(workspaces, eq(workspaces.id, members.workspaceId))
    .where(eq(members.userId, userId));
  return row ?? null;
}

/** Creates a company and makes the given user its admin. */
export async function createWorkspace(
  db: Database,
  input: { userId: string; companyName: string },
): Promise<Workspace> {
  try {
    return await db.transaction(async (tx) => {
      const [workspace] = await tx.insert(workspaces).values({ name: input.companyName }).returning();
      await tx
        .insert(members)
        .values({ workspaceId: workspace.id, userId: input.userId, role: "admin" });
      return workspace;
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new AppError("conflict", "You already belong to a company.");
    }
    throw error;
  }
}
