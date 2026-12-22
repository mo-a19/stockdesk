import type { Role } from "@/db/schema";

/** Every protected action in the app, and the roles allowed to do it. */
const rules = {
  "stock.view": ["admin", "manager", "staff"],
  "stock.adjust": ["admin", "manager", "staff"],
  "stock.transfer": ["admin", "manager", "staff"],
  "orders.receive": ["admin", "manager", "staff"],
  "products.manage": ["admin", "manager"],
  "locations.manage": ["admin", "manager"],
  "suppliers.manage": ["admin", "manager"],
  "orders.manage": ["admin", "manager"],
  "reports.view": ["admin", "manager"],
  "team.manage": ["admin"],
  "settings.manage": ["admin"],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof rules;

export function can(role: Role, permission: Permission): boolean {
  return (rules[permission] as readonly Role[]).includes(role);
}

export const roleLabels: Record<Role, string> = {
  admin: "Admin",
  manager: "Manager",
  staff: "Staff",
};
