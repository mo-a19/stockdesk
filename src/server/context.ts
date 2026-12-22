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

export function requirePermission(ctx: Ctx, permission: Permission): void {
  if (!can(ctx.role, permission)) {
    throw new AppError("forbidden", "Your role doesn't allow this. Ask an admin if you need access.");
  }
}
