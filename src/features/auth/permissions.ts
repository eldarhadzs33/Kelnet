/**
 * Role & module based access rules (pure). Enforced on the server by `src/server/authorization`.
 */
import type { ModuleType, PreparationStation, UserRole } from "@/generated/prisma/enums";
import { AppError } from "@/lib/errors";

export type StaffArea = "waiter" | "kitchen" | "bar" | "manager" | "admin";

export const AREA_ROLES: Record<StaffArea, readonly UserRole[]> = {
  waiter: ["MANAGER", "WAITER"],
  kitchen: ["MANAGER", "KITCHEN"],
  bar: ["MANAGER", "BAR"],
  manager: ["MANAGER"],
  admin: ["SUPER_ADMIN"],
};

/** Module that must be enabled for an area to be usable. */
export const AREA_MODULE: Partial<Record<StaffArea, ModuleType>> = {
  waiter: "CORE_ORDERING",
  kitchen: "KITCHEN_DISPLAY",
  bar: "BAR_DISPLAY",
};

/** Modules that are fully implemented and may be toggled by the platform administrator. */
export const IMPLEMENTED_MODULES: readonly ModuleType[] = ["CORE_ORDERING", "KITCHEN_DISPLAY", "BAR_DISPLAY"];

export const PLANNED_MODULES: readonly ModuleType[] = [
  "RESERVATIONS",
  "ADVANCED_ANALYTICS",
  "MULTILINGUAL_MENU",
  "PROMOTIONS",
  "FLOOR_PLAN",
  "CUSTOMER_FEEDBACK",
];

export function isModuleImplemented(module: ModuleType): boolean {
  return IMPLEMENTED_MODULES.includes(module);
}

export function assertModuleToggleAllowed(module: ModuleType, enable: boolean): void {
  if (enable && !isModuleImplemented(module)) {
    throw new AppError("FORBIDDEN", "Ovaj modul je u planu i još nije dostupan za aktivaciju.");
  }
}

export function canAccessArea(role: UserRole, area: StaffArea, enabledModules: ReadonlySet<ModuleType>): boolean {
  if (!AREA_ROLES[area].includes(role)) return false;
  const required = AREA_MODULE[area];
  return required ? enabledModules.has(required) : true;
}

/** Which preparation station a role may operate. Managers may operate all. */
export function canOperateStation(role: UserRole, station: PreparationStation): boolean {
  if (role === "MANAGER") return true;
  if (station === "KITCHEN") return role === "KITCHEN";
  if (station === "BAR") return role === "BAR";
  return role === "WAITER";
}

/**
 * Station access including module state: kitchen/bar staff lose access when their module is
 * disabled, and the waiter takes over items left at a station whose module was switched off.
 */
export function canHandleStation(
  role: UserRole,
  station: PreparationStation,
  enabled: ReadonlySet<ModuleType>,
): boolean {
  const moduleOn =
    station === "KITCHEN" ? enabled.has("KITCHEN_DISPLAY") : station === "BAR" ? enabled.has("BAR_DISPLAY") : true;
  if (role === "MANAGER") return true;
  if (role === "WAITER") return station === "WAITER" || !moduleOn;
  return moduleOn && canOperateStation(role, station);
}

/** Home route for a role after login. */
export function homeForRole(role: UserRole): string {
  switch (role) {
    case "SUPER_ADMIN":
      return "/admin";
    case "MANAGER":
      return "/manager";
    case "WAITER":
      return "/waiter";
    case "KITCHEN":
      return "/kitchen";
    case "BAR":
      return "/bar";
  }
}

/**
 * Tenant guard: a staff member may only touch records of the restaurant their membership
 * belongs to. Never trust a restaurantId coming from the client.
 */
export function assertSameTenant(ctxRestaurantId: string, resourceRestaurantId: string): void {
  if (ctxRestaurantId !== resourceRestaurantId) {
    throw new AppError("NOT_FOUND", "Zapis nije pronađen.");
  }
}

export function stationModules(enabled: ReadonlySet<ModuleType>) {
  return { kitchen: enabled.has("KITCHEN_DISPLAY"), bar: enabled.has("BAR_DISPLAY") };
}
