import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/db";
import { members, products, rateLimits, stockLevels, stockMovements, users, workspaces } from "@/db/schema";
import { DEMO_WORKSPACE_ID, restoreDemo } from "@/server/demo/seed";
import { clearRateLimit, hitRateLimit } from "@/server/rate-limit";
import { createWorkspace, findMembership } from "@/server/services/workspaces";
import { createTestCompany, createTestDb, createTestUser } from "../helpers/db";

let db: Database;
let close: () => Promise<void>;
beforeAll(async () => ({ db, close } = await createTestDb()));
afterAll(() => close());

describe("workspaces", () => {
  it("makes the person who signs up the admin of a new company", async () => {
    const user = await createTestUser(db);
    const workspace = await createWorkspace(db, { userId: user.id, companyName: "Northgate" });
    expect(await findMembership(db, user.id)).toEqual({ workspace, role: "admin" });
  });

  it("does not leave an empty company behind when the user already has one", async () => {
    const ctx = await createTestCompany(db);
    await expect(createWorkspace(db, { userId: ctx.userId, companyName: "Second Co" })).rejects.toThrow(
      /already belong/,
    );
    expect(await db.select().from(workspaces).where(eq(workspaces.name, "Second Co"))).toHaveLength(0);
  });

  it("finds no company for a user without one", async () => {
    const user = await createTestUser(db);
    expect(await findMembership(db, user.id)).toBeNull();
  });
});

describe("rate limiting", () => {
  const limit = { key: "test", max: 3, windowSeconds: 60 };

  it("blocks after the maximum, and works again after a reset", async () => {
    for (let i = 0; i < 3; i++) await hitRateLimit(db, limit);
    await expect(hitRateLimit(db, limit)).rejects.toThrow(/Too many attempts/);
    await hitRateLimit(db, { ...limit, key: "someone-else" });
    await clearRateLimit(db, limit.key);
    await hitRateLimit(db, limit);
  });

  it("starts counting again when the time is over", async () => {
    await db.insert(rateLimits).values({ key: "old", count: 99, resetAt: new Date(Date.now() - 1000) });
    await hitRateLimit(db, { ...limit, key: "old" });
    const [row] = await db.select().from(rateLimits).where(eq(rateLimits.key, "old"));
    expect(row.count).toBe(1);
    expect(row.resetAt.getTime()).toBeGreaterThan(Date.now());
  });
});

describe("demo restore", () => {
  it("can run again and again, and touches only the demo company", async () => {
    const other = await createTestCompany(db, "Real Company");
    await restoreDemo(db);
    await db.update(workspaces).set({ name: "Changed" }).where(eq(workspaces.id, DEMO_WORKSPACE_ID));
    await db.update(users).set({ name: "Changed" }).where(eq(users.id, "demo-admin"));
    await restoreDemo(db);

    const [demo] = await db.select().from(workspaces).where(eq(workspaces.id, DEMO_WORKSPACE_ID));
    expect(demo).toMatchObject({ name: "Fernhill Supply Co.", isDemo: true });
    expect(await db.select().from(members).where(eq(members.workspaceId, DEMO_WORKSPACE_ID))).toHaveLength(3);
    expect((await findMembership(db, other.userId))?.workspace.name).toBe("Real Company");
  });

  it("creates history that matches the stock exactly", async () => {
    await restoreDemo(db);
    const rows = await db.select().from(products).where(eq(products.workspaceId, DEMO_WORKSPACE_ID));
    const levels = await db.select().from(stockLevels).where(eq(stockLevels.workspaceId, DEMO_WORKSPACE_ID));
    const history = await db
      .select()
      .from(stockMovements)
      .where(eq(stockMovements.workspaceId, DEMO_WORKSPACE_ID))
      .orderBy(stockMovements.sequence);
    expect(rows).toHaveLength(40);

    for (const product of rows) {
      const moves = history.filter((m) => m.productId === product.id);
      expect(moves.reduce((sum, m) => sum + m.quantityChange, 0), product.name).toBe(product.totalQuantity);
      expect(moves.reduce((sum, m) => sum + m.valueChangeMinor, 0n), product.name).toBe(product.stockValueMinor);
      for (const level of levels.filter((l) => l.productId === product.id)) {
        const last = moves.filter((m) => m.locationId === level.locationId).at(-1);
        expect(last?.quantityAfter, product.name).toBe(level.quantity);
      }
    }
    // The page sorts by time, so time and saved order must agree.
    const byTime = history.toSorted((a, b) => +a.createdAt - +b.createdAt || a.sequence - b.sequence);
    const perShelf = (list: typeof history) => list.filter((m) => m.productId === rows[0].id).map((m) => m.id);
    expect(perShelf(byTime)).toEqual(perShelf(history));
    expect(history.every((m) => m.createdAt <= new Date())).toBe(true);
  });
});
