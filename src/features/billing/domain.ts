/**
 * Pure billing logic. A bill is the internal summary of one table visit (not a fiscal receipt).
 */
import type { BillStatus, OrderStatus } from "@/generated/prisma/enums";
import { BILLABLE_ORDER_STATUSES } from "@/features/orders/domain";
import { AppError } from "@/lib/errors";

export interface BillableOrder {
  status: OrderStatus;
  totalMinor: number;
}

/** Sum of approved orders. Pending, rejected and cancelled orders are excluded. */
export function calculateBillTotal(orders: readonly BillableOrder[]): number {
  return orders
    .filter((o) => BILLABLE_ORDER_STATUSES.includes(o.status))
    .reduce((sum, o) => {
      if (!Number.isSafeInteger(o.totalMinor)) throw new Error("Invalid order total");
      return sum + o.totalMinor;
    }, 0);
}

/**
 * Guard for payment confirmation:
 * - a bill can be paid only once;
 * - orders waiting for approval must be accepted or rejected first;
 * - approved orders must be delivered (or cancelled) before the visit is closed.
 */
export function assertCanConfirmPayment(
  bill: { status: BillStatus },
  orders: readonly { status: OrderStatus }[],
): void {
  if (bill.status === "PAID") {
    throw new AppError("ALREADY_PAID", "Ovaj račun je već naplaćen.");
  }
  if (bill.status === "CANCELLED") {
    throw new AppError("CONFLICT", "Račun je poništen.");
  }
  if (orders.some((o) => o.status === "PENDING")) {
    throw new AppError(
      "OPEN_ORDERS",
      "Sto ima narudžbe koje čekaju odobrenje. Prihvatite ili odbijte ih prije naplate.",
    );
  }
  if (orders.some((o) => o.status === "ACCEPTED" || o.status === "IN_PREPARATION" || o.status === "READY")) {
    throw new AppError(
      "OPEN_ORDERS",
      "Sto ima narudžbe koje još nisu dostavljene. Označite ih kao dostavljene ili ih otkažite.",
    );
  }
}
