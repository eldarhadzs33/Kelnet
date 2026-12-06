import "server-only";
import { db, type Tx } from "@/server/db";
import { AppError, isUniqueViolation, notFound } from "@/lib/errors";
import { audit } from "@/server/audit";
import type { StaffContext } from "@/server/authorization/context";
import { assertCanConfirmPayment, calculateBillTotal } from "@/features/billing/domain";
import type { ConfirmPaymentInput } from "@/features/service-requests/schemas";
import { lockBill, lockTableSession } from "./tenant";

/**
 * Waiter confirms that the guest paid (cash or card, physically at the table) and the visit is
 * closed – all in ONE transaction:
 *   bill → PAID (total frozen), Payment row (unique per bill), visit → CLOSED (table released),
 *   customer device sessions revoked, open service requests resolved, audit log entry.
 * The bill row is locked (SELECT … FOR UPDATE) so a double click cannot pay twice; the unique
 * Payment.billId constraint is a second line of defence.
 */
export async function confirmPayment(ctx: StaffContext, billId: string, input: ConfirmPaymentInput) {
  try {
    return await db.$transaction(async (tx) => {
      await lockBill(tx, billId, ctx.restaurantId);
      const bill = await tx.bill.findFirst({
        where: { id: billId, restaurantId: ctx.restaurantId },
        include: {
          tableSession: {
            include: { table: true, orders: { select: { id: true, status: true, totalMinor: true } } },
          },
        },
      });
      if (!bill) throw notFound("Račun");
      await lockTableSession(tx, bill.tableSessionId, ctx.restaurantId);

      const orders = bill.tableSession.orders;
      assertCanConfirmPayment(bill, orders);
      const total = calculateBillTotal(orders);
      if (total === 0) {
        throw new AppError("CONFLICT", "Račun je prazan. Zatvorite sto bez naplate.");
      }
      if (input.expectedTotalMinor !== undefined && input.expectedTotalMinor !== total) {
        throw new AppError("CONFLICT", "Iznos računa se promijenio. Provjerite račun i pokušajte ponovo.");
      }
      const method = input.method ?? bill.requestedPaymentMethod;
      if (!method) throw new AppError("VALIDATION", "Odaberite način plaćanja.");

      const now = new Date();
      const updated = await tx.bill.updateMany({
        where: { id: bill.id, status: { in: ["OPEN", "PAYMENT_REQUESTED"] } },
        data: { status: "PAID", totalMinor: total, paidAt: now, closedByUserId: ctx.userId },
      });
      if (updated.count !== 1) throw new AppError("ALREADY_PAID", "Ovaj račun je već naplaćen.");

      await tx.payment.create({
        data: {
          restaurantId: ctx.restaurantId,
          billId: bill.id,
          method,
          amountMinor: total,
          receivedByUserId: ctx.userId,
        },
      });
      await closeVisit(tx, ctx, bill.tableSessionId, now);
      await audit(
        {
          restaurantId: ctx.restaurantId,
          actorUserId: ctx.userId,
          action: "bill.paid",
          entityType: "Bill",
          entityId: bill.id,
          metadata: { totalMinor: total, method, table: bill.tableSession.table.number },
        },
        tx,
      );
      return { billId: bill.id, status: "PAID" as const, totalMinor: total, method };
    });
  } catch (error) {
    if (isUniqueViolation(error, "billId")) throw new AppError("ALREADY_PAID", "Ovaj račun je već naplaćen.");
    throw error;
  }
}

async function closeVisit(tx: Tx, ctx: StaffContext, tableSessionId: string, now: Date) {
  await tx.tableSession.update({
    where: { id: tableSessionId },
    data: { status: "CLOSED", activeTableKey: null, closedAt: now, closedByUserId: ctx.userId, lastActivityAt: now },
  });
  // Ordering permissions of every device at this table end now.
  await tx.customerSession.updateMany({
    where: { tableSessionId, revokedAt: null },
    data: { revokedAt: now },
  });
  await tx.serviceRequest.updateMany({
    where: { tableSessionId, status: "OPEN" },
    data: { status: "RESOLVED", openKey: null, resolvedAt: now, resolvedByUserId: ctx.userId },
  });
}

/** Release a table whose guests ordered nothing billable (e.g. left without ordering). */
export async function closeEmptyVisit(ctx: StaffContext, tableSessionId: string) {
  return db.$transaction(async (tx) => {
    const visit = await lockTableSession(tx, tableSessionId, ctx.restaurantId);
    if (visit.status !== "OPEN") throw new AppError("CONFLICT", "Posjeta je već zatvorena.");
    const orders = await tx.order.findMany({ where: { tableSessionId }, select: { status: true, totalMinor: true } });
    if (orders.some((o) => o.status === "PENDING")) {
      throw new AppError("OPEN_ORDERS", "Sto ima narudžbe koje čekaju odobrenje.");
    }
    if (calculateBillTotal(orders) > 0) {
      throw new AppError("CONFLICT", "Sto ima račun za naplatu. Potvrdite plaćanje.");
    }
    const now = new Date();
    await tx.bill.updateMany({
      where: { tableSessionId, status: { in: ["OPEN", "PAYMENT_REQUESTED"] } },
      data: { status: "CANCELLED" },
    });
    await closeVisit(tx, ctx, tableSessionId, now);
    await audit(
      {
        restaurantId: ctx.restaurantId,
        actorUserId: ctx.userId,
        action: "table.close_empty",
        entityType: "TableSession",
        entityId: tableSessionId,
      },
      tx,
    );
    return { tableSessionId, status: "CLOSED" as const };
  });
}
