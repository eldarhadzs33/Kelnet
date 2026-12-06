/**
 * Waiter-facing table status, derived from the open visit's orders and service requests.
 */
import type { OrderStatus, ServiceRequestType } from "@/generated/prisma/enums";

export type TableLiveStatus = "FREE" | "OCCUPIED" | "NEW_ORDER" | "IN_PREPARATION" | "READY" | "BILL_REQUESTED";

export const TABLE_STATUS_META: Record<
  TableLiveStatus,
  { label: string; tone: "green" | "blue" | "orange" | "purple" | "teal" | "red"; priority: number }
> = {
  BILL_REQUESTED: { label: "Traži račun", tone: "red", priority: 6 },
  NEW_ORDER: { label: "Nova narudžba", tone: "orange", priority: 5 },
  READY: { label: "Spremno za dostavu", tone: "teal", priority: 4 },
  IN_PREPARATION: { label: "U pripremi", tone: "purple", priority: 3 },
  OCCUPIED: { label: "Zauzet", tone: "blue", priority: 2 },
  FREE: { label: "Slobodan", tone: "green", priority: 1 },
};

export function deriveTableStatus(input: {
  hasOpenSession: boolean;
  orderStatuses: readonly OrderStatus[];
  openRequestTypes: readonly ServiceRequestType[];
}): TableLiveStatus {
  if (!input.hasOpenSession) return "FREE";
  if (input.openRequestTypes.includes("BILL")) return "BILL_REQUESTED";
  if (input.orderStatuses.includes("PENDING")) return "NEW_ORDER";
  if (input.orderStatuses.includes("READY")) return "READY";
  if (input.orderStatuses.some((s) => s === "ACCEPTED" || s === "IN_PREPARATION")) {
    return "IN_PREPARATION";
  }
  return "OCCUPIED";
}

/** Generate a 4-digit visit PIN. */
export function generatePin(random: () => number = Math.random): string {
  return Math.floor(random() * 10_000)
    .toString()
    .padStart(4, "0");
}
