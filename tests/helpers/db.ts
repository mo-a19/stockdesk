import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { type Database } from "@/db";
import * as schema from "@/db/schema";
import type { Role } from "@/db/schema";
import type { Ctx } from "@/server/context";
import { createWorkspace } from "@/server/services/workspaces";

/** A fresh, empty database in memory with every migration applied. */
export async function createTestDb(): Promise<{ db: Database; close: () => Promise<void> }> {
  const client = await PGlite.create();
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: "drizzle" });
  return { db: db as unknown as Database, close: () => client.close() };
}

let counter = 0;

export async function createTestUser(db: Database, name = "Test User") {
  const id = `user-${++counter}`;
  await db.insert(schema.users).values({ id, name, email: `${id}@test.example` });
  return { id, name };
}

/** Creates a company with one admin and returns who they are. */
export async function createTestCompany(db: Database, companyName = "Test Company"): Promise<Ctx> {
  const user = await createTestUser(db, `${companyName} Admin`);
  const workspace = await createWorkspace(db, { userId: user.id, companyName });
  return { workspaceId: workspace.id, userId: user.id, userName: user.name, role: "admin", isDemo: false };
}

/** Adds a teammate with another role to the same company. */
export async function addTeammate(db: Database, ctx: Ctx, role: Role): Promise<Ctx> {
  const user = await createTestUser(db, `Test ${role}`);
  await db.insert(schema.members).values({ workspaceId: ctx.workspaceId, userId: user.id, role });
  return { ...ctx, userId: user.id, userName: user.name, role };
}
