import { describe, expect, it } from "vitest";
import { can } from "@/lib/permissions";
import { type Ctx, requirePermission } from "@/server/context";

describe("roles", () => {
  it("gives admins everything, including team and settings", () => {
    expect(can("admin", "team.manage")).toBe(true);
    expect(can("admin", "settings.manage")).toBe(true);
    expect(can("admin", "orders.manage")).toBe(true);
  });

  it("lets managers run products, suppliers, orders and reports, but not the team", () => {
    for (const p of ["products.manage", "suppliers.manage", "orders.manage", "orders.receive", "reports.view"] as const) {
      expect(can("manager", p)).toBe(true);
    }
    expect(can("manager", "team.manage")).toBe(false);
    expect(can("manager", "settings.manage")).toBe(false);
  });

  it("limits staff to viewing stock, receiving and adjusting", () => {
    for (const p of ["stock.view", "stock.adjust", "orders.receive"] as const) {
      expect(can("staff", p)).toBe(true);
    }
    for (const p of ["products.manage", "suppliers.manage", "orders.manage", "reports.view", "team.manage"] as const) {
      expect(can("staff", p)).toBe(false);
    }
  });

  it("throws on the server when the role is not allowed", () => {
    const staff: Ctx = { workspaceId: "w", userId: "u", userName: "Sam", role: "staff", isDemo: false };
    expect(() => requirePermission(staff, "products.manage")).toThrow(/role doesn't allow/);
    expect(() => requirePermission(staff, "stock.adjust")).not.toThrow();
  });
});
