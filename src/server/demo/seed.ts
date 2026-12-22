import { eq } from "drizzle-orm";
import { hashPassword } from "better-auth/crypto";
import type { Database } from "@/db";
import { accounts, members, users, workspaces } from "@/db/schema";
import { DEMO_PASSWORD, demoUsers } from "@/lib/demo";

export const DEMO_WORKSPACE_ID = "d3a00000-0000-4000-8000-000000000001";

/**
 * Puts the demo company back to its starting state, in one transaction.
 * Only the demo workspace and the three demo logins are touched.
 */
export async function restoreDemo(db: Database): Promise<void> {
  const password = await hashPassword(DEMO_PASSWORD);

  await db.transaction(async (tx) => {
    // Deleting the workspace also deletes everything that belongs to it.
    await tx.delete(workspaces).where(eq(workspaces.id, DEMO_WORKSPACE_ID));

    for (const { id, name, email } of demoUsers) {
      await tx
        .insert(users)
        .values({ id, name, email, emailVerified: true })
        .onConflictDoUpdate({ target: users.id, set: { name, email } });
      await tx.delete(accounts).where(eq(accounts.userId, id));
      await tx
        .insert(accounts)
        .values({ id: `${id}-login`, userId: id, accountId: id, providerId: "credential", password });
    }

    await tx
      .insert(workspaces)
      .values({ id: DEMO_WORKSPACE_ID, name: "Fernhill Supply Co.", currency: "USD", isDemo: true });
    await tx
      .insert(members)
      .values(demoUsers.map((user) => ({ workspaceId: DEMO_WORKSPACE_ID, userId: user.id, role: user.role })));
  });
}
