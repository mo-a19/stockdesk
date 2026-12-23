import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Database } from "@/db";
import { invites, products, workspaces } from "@/db/schema";
import type { Ctx } from "@/server/context";
import { canChangeCurrency, changeOwnName, deleteCompany, updateCompany } from "@/server/services/settings";
import {
  acceptInvite, changeRole, createInvite, findInvite, listInvites, listMembers, removeInvite, removeMember,
} from "@/server/services/team";
import { findMembership } from "@/server/services/workspaces";
import { addTeammate, createTestCompany, createTestDb, createTestUser } from "../helpers/db";
import { addProduct } from "../helpers/stock";

let db: Database;
let close: () => Promise<void>;
let ctx: Ctx;
beforeAll(async () => ({ db, close } = await createTestDb()));
afterAll(() => close());
beforeEach(async () => {
  ctx = await createTestCompany(db, "Northgate");
});

const invite = (role: "admin" | "manager" | "staff" = "staff") => createInvite(db, ctx, { label: "Sam", role });
const memberOf = async (who: Ctx) => (await listMembers(db, ctx)).find((m) => m.userId === who.userId)?.id ?? "";
const details = { name: "Northgate", email: "", phone: "", address: "", taxNumber: "" };

describe("invite links", () => {
  it("add one person with the chosen role, once", async () => {
    const token = await invite("manager");
    expect(await findInvite(db, token)).toEqual({ company: "Northgate", role: "manager" });
    const [first, second] = [await createTestUser(db), await createTestUser(db)];
    await acceptInvite(db, first.id, token);
    expect(await findMembership(db, first.id)).toMatchObject({ role: "manager", workspace: { id: ctx.workspaceId } });
    expect(await findInvite(db, token)).toBeNull();
    await expect(acceptInvite(db, second.id, token)).rejects.toMatchObject({ code: "not_found" });
    expect(await findMembership(db, second.id)).toBeNull();
  });

  it("never save the secret itself", async () => {
    const token = await invite();
    const [row] = await db.select().from(invites).where(eq(invites.workspaceId, ctx.workspaceId));
    expect(JSON.stringify(row)).not.toContain(token);
    expect(JSON.stringify(await listInvites(db, ctx))).not.toContain(row.tokenHash);
  });

  it("stop working when they are removed or too old", async () => {
    const user = await createTestUser(db);
    const removed = await invite();
    await removeInvite(db, ctx, (await listInvites(db, ctx))[0].id);
    await expect(acceptInvite(db, user.id, removed)).rejects.toMatchObject({ code: "not_found" });
    const old = await invite();
    await db.update(invites).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(invites.workspaceId, ctx.workspaceId));
    await expect(acceptInvite(db, user.id, old)).rejects.toMatchObject({ code: "not_found" });
    expect(await listInvites(db, ctx)).toEqual([]);
  });

  it("stay unused when the person already has a company", async () => {
    const other = await createTestCompany(db);
    const token = await invite();
    await expect(acceptInvite(db, other.userId, token)).rejects.toMatchObject({ code: "conflict" });
    expect(await findInvite(db, token)).not.toBeNull();
  });
});

describe("team", () => {
  it("lets admins change roles and remove people, but not themselves", async () => {
    const staff = await addTeammate(db, ctx, "staff");
    await changeRole(db, ctx, await memberOf(staff), "manager");
    expect((await findMembership(db, staff.userId))?.role).toBe("manager");
    await removeMember(db, ctx, await memberOf(staff));
    expect(await findMembership(db, staff.userId)).toBeNull();
    await expect(changeRole(db, ctx, await memberOf(ctx), "staff")).rejects.toMatchObject({ code: "conflict" });
    await expect(removeMember(db, ctx, await memberOf(ctx))).rejects.toMatchObject({ code: "conflict" });
  });

  it("is only for admins of the same company", async () => {
    const manager = await addTeammate(db, ctx, "manager");
    const stranger = await createTestCompany(db);
    const target = await memberOf(manager);
    await expect(listMembers(db, manager)).rejects.toMatchObject({ code: "forbidden" });
    await expect(createInvite(db, manager, { label: "x", role: "admin" })).rejects.toMatchObject({ code: "forbidden" });
    await expect(changeRole(db, manager, target, "admin")).rejects.toMatchObject({ code: "forbidden" });
    await expect(removeMember(db, stranger, target)).rejects.toMatchObject({ code: "not_found" });
    await invite();
    const [open] = await listInvites(db, ctx);
    await expect(removeInvite(db, stranger, open.id)).rejects.toMatchObject({ code: "not_found" });
    expect(await listInvites(db, stranger)).toEqual([]);
    // Someone who lost the admin role a moment ago can't use an old page.
    const former = await addTeammate(db, ctx, "admin");
    await changeRole(db, ctx, await memberOf(former), "staff");
    await expect(removeMember(db, former, target)).rejects.toMatchObject({ code: "forbidden" });
  });
});

describe("settings", () => {
  it("saves company details, and the currency only while there are no products", async () => {
    await updateCompany(db, ctx, { ...details, name: "New name", phone: "123", currency: "EUR" });
    const read = async () => (await db.select().from(workspaces).where(eq(workspaces.id, ctx.workspaceId)))[0];
    expect(await read()).toMatchObject({ name: "New name", phone: "123", currency: "EUR" });
    await addProduct(db, ctx);
    expect(await canChangeCurrency(db, ctx)).toBe(false);
    await expect(updateCompany(db, ctx, { ...details, currency: "JPY" })).rejects.toMatchObject({ code: "conflict" });
    await updateCompany(db, ctx, { ...details, currency: "EUR" });
    expect(await read()).toMatchObject({ name: "Northgate", currency: "EUR" });
    const manager = await addTeammate(db, ctx, "manager");
    await expect(updateCompany(db, manager, details)).rejects.toMatchObject({ code: "forbidden" });
  });

  it("deletes only the own company, after typing its name", async () => {
    const other = await createTestCompany(db, "Other");
    await addProduct(db, ctx);
    await expect(deleteCompany(db, ctx, "northgate?")).rejects.toMatchObject({ code: "invalid" });
    await deleteCompany(db, ctx, " Northgate ");
    expect(await findMembership(db, ctx.userId)).toBeNull();
    expect(await db.select().from(products).where(eq(products.workspaceId, ctx.workspaceId))).toEqual([]);
    expect(await findMembership(db, other.userId)).not.toBeNull();
  });

  it("switches off team, login and delete in the demo", async () => {
    const teammate = await addTeammate(db, ctx, "staff");
    const target = await memberOf(teammate);
    const demo = { ...ctx, isDemo: true };
    const blocked = [
      () => createInvite(db, demo, { label: "x", role: "staff" }),
      () => changeRole(db, demo, target, "admin"),
      () => removeMember(db, demo, target),
      () => deleteCompany(db, demo, "Northgate"),
      () => changeOwnName(db, demo, "Someone"),
    ];
    for (const attempt of blocked) await expect(attempt()).rejects.toThrow("switched off in the demo");
  });
});
