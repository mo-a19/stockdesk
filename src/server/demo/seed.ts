import { eq, sql } from "drizzle-orm";
import { hashPassword } from "better-auth/crypto";
import type { Database } from "@/db";
import {
  accounts,
  locations,
  members,
  products,
  purchaseOrderEvents,
  purchaseOrderItems,
  purchaseOrders,
  receiptItems,
  receipts,
  stockLevels,
  stockMovements,
  supplierContacts,
  supplierProducts,
  suppliers,
  transferItems,
  transfers,
  users,
  workspaces,
} from "@/db/schema";
import { DEMO_PASSWORD, demoUsers } from "@/lib/demo";
import { demoPurchasing } from "./orders";
import { demoId, simulateDemo } from "./simulate";

export const DEMO_WORKSPACE_ID = "d3a00000-0000-4000-8000-000000000001";

/**
 * Puts the demo company back to its starting state, in one transaction.
 * Only the demo workspace and the three demo logins are touched.
 */
export async function restoreDemo(db: Database): Promise<void> {
  const password = await hashPassword(DEMO_PASSWORD);

  await db.transaction(async (tx) => {
    // Two resets at the same moment wait for each other.
    await tx.execute(sql`select pg_advisory_xact_lock(3050)`);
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
      .values({
        id: DEMO_WORKSPACE_ID,
        name: "Fernhill Supply Co.",
        email: "buying@fernhill.example",
        phone: "+1 555 0100",
        address: "Riverside Road 14\nFernhill 2040",
        currency: "USD",
        isDemo: true,
      });
    await tx
      .insert(members)
      .values(demoUsers.map((user) => ({ workspaceId: DEMO_WORKSPACE_ID, userId: user.id, role: user.role })));

    const now = new Date();
    const purchasing = demoPurchasing(DEMO_WORKSPACE_ID, now, demoId);
    const data = simulateDemo(DEMO_WORKSPACE_ID, now, purchasing.deliveries);
    await tx.insert(locations).values(data.locations);
    await tx.insert(products).values(data.products);
    await tx.insert(suppliers).values(purchasing.suppliers);
    await tx.insert(supplierContacts).values(purchasing.contacts);
    await tx.insert(supplierProducts).values(purchasing.links);
    await tx.insert(purchaseOrders).values(purchasing.orders);
    await tx.insert(purchaseOrderItems).values(purchasing.items);
    await tx.insert(purchaseOrderEvents).values(purchasing.events);
    await tx.insert(receipts).values(purchasing.receipts);
    await tx.insert(receiptItems).values(purchasing.receiptItems);
    await tx.insert(stockLevels).values(data.stockLevels);
    await tx.insert(transfers).values(data.transfers);
    await tx.insert(transferItems).values(data.transferItems);
    // In parts, because one statement can only have a limited number of values.
    for (let i = 0; i < data.stockMovements.length; i += 500) {
      await tx.insert(stockMovements).values(data.stockMovements.slice(i, i + 500));
    }

    await tx
      .update(workspaces)
      .set({ nextOrderNumber: purchasing.nextOrderNumber })
      .where(eq(workspaces.id, DEMO_WORKSPACE_ID));
  });
}
