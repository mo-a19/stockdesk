import type { Role } from "@/db/schema";
import { can, type Permission } from "@/lib/permissions";
import { AppError } from "./errors";

/** Who is asking, and for which company. Every service needs one of these. */
export type Ctx = {
  workspaceId: string;
  userId: string;
  userName: string;
  role: Role;
  isDemo: boolean;
};

/** The demo login is shared by everyone, so some things are switched off there. */
export function refuseInDemo(ctx: Ctx): void {
  if (ctx.isDemo) {
    throw new AppError("forbidden", "This is switched off in the demo. Create your own company to try it.");
  }
}

export function requirePermission(ctx: Ctx, permission: Permission): void {
  if (!can(ctx.role, permission)) {
    throw new AppError("forbidden", "Your role doesn't allow this. Ask an admin if you need access.");
  }
}
