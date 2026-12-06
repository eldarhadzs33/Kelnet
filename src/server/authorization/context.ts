import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import type { ModuleType, UserRole } from "@/generated/prisma/enums";
import { auth } from "@/auth";
import { db } from "@/server/db";
import { AppError } from "@/lib/errors";
import { AREA_MODULE, AREA_ROLES, homeForRole, type StaffArea } from "@/features/auth/permissions";

/** Authenticated staff member bound to exactly one restaurant (tenant). */
export interface StaffContext {
  kind: "staff";
  userId: string;
  name: string;
  email: string;
  role: Exclude<UserRole, "SUPER_ADMIN">;
  restaurantId: string;
  restaurant: { id: string; name: string; slug: string };
  modules: ReadonlySet<ModuleType>;
}

/** Platform super administrator (not bound to a restaurant). */
export interface AdminContext {
  kind: "admin";
  userId: string;
  name: string;
  email: string;
  role: "SUPER_ADMIN";
}

export type AuthContext = StaffContext | AdminContext;

/**
 * Resolve the current user from the session cookie AND re-validate against the database on
 * every request: deactivated users, revoked memberships and deactivated restaurants lose access
 * immediately, even if their JWT is still valid. The tenant id always comes from the membership.
 */
export const getAuthContext = cache(async (): Promise<AuthContext | null> => {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return null;

  const user = await db.user.findUnique({
    where: { id: userId },
    include: {
      memberships: {
        where: { active: true, restaurant: { status: "ACTIVE" } },
        orderBy: { createdAt: "asc" },
        take: 1,
        include: {
          restaurant: {
            select: {
              id: true,
              name: true,
              slug: true,
              modules: { where: { enabled: true }, select: { module: true } },
            },
          },
        },
      },
    },
  });
  if (!user || !user.active) return null;

  if (user.isSuperAdmin) {
    return { kind: "admin", userId: user.id, name: user.name, email: user.email, role: "SUPER_ADMIN" };
  }

  const membership = user.memberships[0];
  if (!membership || membership.role === "SUPER_ADMIN") return null;
  const { modules, ...restaurant } = membership.restaurant;
  return {
    kind: "staff",
    userId: user.id,
    name: user.name,
    email: user.email,
    role: membership.role,
    restaurantId: membership.restaurantId,
    restaurant,
    modules: new Set(modules.map((m) => m.module)),
  };
});

export interface StaffRequirement {
  area?: StaffArea;
  roles?: readonly UserRole[];
  module?: ModuleType;
}

function checkStaff(ctx: StaffContext, req: StaffRequirement): AppError | null {
  const roles = req.roles ?? (req.area ? AREA_ROLES[req.area] : undefined);
  if (roles && !roles.includes(ctx.role)) return new AppError("FORBIDDEN", "Nemate pristup ovoj radnji.");
  const required = req.module ?? (req.area ? AREA_MODULE[req.area] : undefined);
  if (required && !ctx.modules.has(required)) {
    return new AppError("MODULE_DISABLED", "Ovaj modul nije aktivan za vaš objekat.");
  }
  return null;
}

/** API guard for restaurant staff. Throws AppError (mapped to 401/403 by the route wrapper). */
export async function requireStaff(req: StaffRequirement = {}): Promise<StaffContext> {
  const ctx = await getAuthContext();
  if (!ctx) throw new AppError("UNAUTHENTICATED", "Prijavite se da biste nastavili.");
  if (ctx.kind !== "staff") throw new AppError("FORBIDDEN", "Nemate pristup ovoj radnji.");
  const error = checkStaff(ctx, req);
  if (error) throw error;
  return ctx;
}

/** API guard for the platform super administrator. */
export async function requireSuperAdmin(): Promise<AdminContext> {
  const ctx = await getAuthContext();
  if (!ctx) throw new AppError("UNAUTHENTICATED", "Prijavite se da biste nastavili.");
  if (ctx.kind !== "admin") throw new AppError("FORBIDDEN", "Nemate pristup ovoj radnji.");
  return ctx;
}

export function homeFor(ctx: AuthContext): string {
  return homeForRole(ctx.role);
}

/**
 * Page guard for staff areas. Redirects anonymous users to /login and users of other roles to
 * their own home. A disabled module does not redirect: the page shows a "module inactive" state.
 */
export async function requireAreaPage(
  area: Exclude<StaffArea, "admin">,
  path: string,
): Promise<{ ctx: StaffContext; moduleEnabled: boolean }> {
  const ctx = await getAuthContext();
  if (!ctx) redirect(`/login?next=${encodeURIComponent(path)}`);
  if (ctx.kind !== "staff" || !AREA_ROLES[area].includes(ctx.role)) redirect(homeFor(ctx));
  const required = AREA_MODULE[area];
  return { ctx, moduleEnabled: required ? ctx.modules.has(required) : true };
}

export async function requireAdminPage(path: string): Promise<AdminContext> {
  const ctx = await getAuthContext();
  if (!ctx) redirect(`/login?next=${encodeURIComponent(path)}`);
  if (ctx.kind !== "admin") redirect(homeFor(ctx));
  return ctx;
}
