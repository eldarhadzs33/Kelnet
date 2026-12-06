import { describe, expect, it } from "vitest";
import {
  assertModuleToggleAllowed,
  assertSameTenant,
  canAccessArea,
  canHandleStation,
  homeForRole,
  IMPLEMENTED_MODULES,
  PLANNED_MODULES,
} from "@/features/auth/permissions";
import type { ModuleType } from "@/generated/prisma/enums";
import { AppError } from "@/lib/errors";

const mods = (...m: ModuleType[]) => new Set<ModuleType>(m);
const FULL = mods("CORE_ORDERING", "KITCHEN_DISPLAY", "BAR_DISPLAY");
const CORE = mods("CORE_ORDERING");

describe("area access (role + module)", () => {
  it("lets each role into its own area only", () => {
    expect(canAccessArea("WAITER", "waiter", FULL)).toBe(true);
    expect(canAccessArea("WAITER", "kitchen", FULL)).toBe(false);
    expect(canAccessArea("WAITER", "manager", FULL)).toBe(false);
    expect(canAccessArea("KITCHEN", "bar", FULL)).toBe(false);
    expect(canAccessArea("BAR", "bar", FULL)).toBe(true);
    expect(canAccessArea("MANAGER", "kitchen", FULL)).toBe(true);
    expect(canAccessArea("SUPER_ADMIN", "admin", FULL)).toBe(true);
    expect(canAccessArea("MANAGER", "admin", FULL)).toBe(false);
  });
  it("closes kitchen and bar screens when their module is off", () => {
    expect(canAccessArea("KITCHEN", "kitchen", CORE)).toBe(false);
    expect(canAccessArea("MANAGER", "bar", CORE)).toBe(false);
    expect(canAccessArea("MANAGER", "manager", mods())).toBe(true);
  });
  it("sends every role to its home screen", () => {
    expect(homeForRole("SUPER_ADMIN")).toBe("/admin");
    expect(homeForRole("MANAGER")).toBe("/manager");
    expect(homeForRole("WAITER")).toBe("/waiter");
    expect(homeForRole("KITCHEN")).toBe("/kitchen");
    expect(homeForRole("BAR")).toBe("/bar");
  });
});

describe("station handling", () => {
  it("keeps kitchen, bar and waiter on their own items", () => {
    expect(canHandleStation("KITCHEN", "KITCHEN", FULL)).toBe(true);
    expect(canHandleStation("KITCHEN", "BAR", FULL)).toBe(false);
    expect(canHandleStation("BAR", "KITCHEN", FULL)).toBe(false);
    expect(canHandleStation("WAITER", "KITCHEN", FULL)).toBe(false);
    expect(canHandleStation("WAITER", "WAITER", FULL)).toBe(true);
    expect(canHandleStation("MANAGER", "BAR", FULL)).toBe(true);
  });
  it("hands items of a switched-off station to the waiter", () => {
    expect(canHandleStation("WAITER", "KITCHEN", CORE)).toBe(true);
    expect(canHandleStation("KITCHEN", "KITCHEN", CORE)).toBe(false);
  });
});

describe("module toggles and tenancy", () => {
  it("only implemented modules can be switched on", () => {
    for (const m of IMPLEMENTED_MODULES) expect(() => assertModuleToggleAllowed(m, true)).not.toThrow();
    for (const m of PLANNED_MODULES) {
      expect(() => assertModuleToggleAllowed(m, true)).toThrow(AppError);
      expect(() => assertModuleToggleAllowed(m, false)).not.toThrow();
    }
  });
  it("answers cross-tenant access with NOT_FOUND (no existence leak)", () => {
    expect(() => assertSameTenant("a", "a")).not.toThrow();
    try {
      assertSameTenant("a", "b");
      expect.unreachable();
    } catch (e) {
      expect((e as AppError).code).toBe("NOT_FOUND");
      expect((e as AppError).status).toBe(404);
    }
  });
});
