/**
 * Customer (device) session rules – pure helpers used by the server and unit tests.
 */
import type { TableSessionStatus } from "@/generated/prisma/enums";

export interface CustomerSessionLike {
  expiresAt: Date;
  revokedAt: Date | null;
  tableSession: { status: TableSessionStatus };
}

export type CustomerSessionState = "VALID" | "EXPIRED" | "REVOKED" | "VISIT_CLOSED";

export function customerSessionState(session: CustomerSessionLike, now: Date = new Date()): CustomerSessionState {
  if (session.revokedAt) return "REVOKED";
  if (session.tableSession.status !== "OPEN") return "VISIT_CLOSED";
  if (session.expiresAt.getTime() <= now.getTime()) return "EXPIRED";
  return "VALID";
}

export function isCustomerSessionValid(session: CustomerSessionLike, now: Date = new Date()) {
  return customerSessionState(session, now) === "VALID";
}

export function customerSessionExpiry(ttlMinutes: number, now: Date = new Date()): Date {
  return new Date(now.getTime() + ttlMinutes * 60_000);
}

/** Cookie holding the customer bearer token for one restaurant. */
export const customerCookieName = (slug: string) => `so_cs_${slug.replace(/[^a-z0-9-]/gi, "")}`;
