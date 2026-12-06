import { describe, expect, it } from "vitest";
import { deriveTableStatus, generatePin } from "@/features/tables/domain";
import { customerCookieName, customerSessionExpiry, customerSessionState } from "@/features/tables/customer-session";

describe("deriveTableStatus", () => {
  const s = (orderStatuses: string[], openRequestTypes: string[] = [], hasOpenSession = true) =>
    deriveTableStatus({
      hasOpenSession,
      orderStatuses: orderStatuses as never,
      openRequestTypes: openRequestTypes as never,
    });
  it("is free without an open visit", () => {
    expect(s(["PENDING"], ["BILL"], false)).toBe("FREE");
  });
  it("prioritises bill request, then new order, then ready", () => {
    expect(s(["PENDING", "READY"], ["BILL"])).toBe("BILL_REQUESTED");
    expect(s(["READY", "PENDING"])).toBe("NEW_ORDER");
    expect(s(["IN_PREPARATION", "READY"])).toBe("READY");
    expect(s(["ACCEPTED"])).toBe("IN_PREPARATION");
    expect(s(["DELIVERED", "REJECTED"])).toBe("OCCUPIED");
    expect(s([], ["CALL_WAITER"])).toBe("OCCUPIED");
  });
});

describe("generatePin", () => {
  it("always returns four digits", () => {
    expect(generatePin(() => 0)).toBe("0000");
    expect(generatePin(() => 0.0421)).toBe("0421");
    expect(generatePin(() => 0.99999)).toBe("9999");
    for (let i = 0; i < 50; i++) expect(generatePin()).toMatch(/^\d{4}$/);
  });
});

describe("customer device sessions", () => {
  const now = new Date("2026-12-05T12:00:00Z");
  const session = (over: Partial<{ expiresAt: Date; revokedAt: Date | null; status: "OPEN" | "CLOSED" }> = {}) => ({
    expiresAt: over.expiresAt ?? new Date(now.getTime() + 60_000),
    revokedAt: over.revokedAt ?? null,
    tableSession: { status: over.status ?? "OPEN" },
  });
  it("is valid while the visit is open and the TTL has not passed", () => {
    expect(customerSessionState(session(), now)).toBe("VALID");
  });
  it("expires exactly at its expiry time", () => {
    expect(customerSessionState(session({ expiresAt: now }), now)).toBe("EXPIRED");
  });
  it("ends when the visit is closed (bill paid) or the session is revoked", () => {
    expect(customerSessionState(session({ status: "CLOSED" }), now)).toBe("VISIT_CLOSED");
    expect(customerSessionState(session({ revokedAt: now, status: "CLOSED" }), now)).toBe("REVOKED");
  });
  it("computes the expiry from the restaurant's TTL", () => {
    expect(customerSessionExpiry(180, now).toISOString()).toBe("2026-12-05T15:00:00.000Z");
  });
  it("uses one cookie per restaurant with a safe name", () => {
    expect(customerCookieName("cafe-central")).toBe("so_cs_cafe-central");
    expect(customerCookieName("a;b=c")).toBe("so_cs_abc");
  });
});
