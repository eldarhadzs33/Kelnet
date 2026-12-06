import "server-only";
import { db } from "@/server/db";
import { AppError, isUniqueViolation, notFound } from "@/lib/errors";
import { rateLimit } from "@/server/rate-limit";
import type { StaffContext } from "@/server/authorization/context";
import { calculateBillTotal } from "@/features/billing/domain";
import type { BillRequestInput, CallWaiterInput } from "@/features/service-requests/schemas";
import type { CustomerContext } from "./customer-session.service";
import { getSettingsOrThrow } from "./tenant";

const openKey = (tableSessionId: string, type: "CALL_WAITER" | "BILL") => `${tableSessionId}:${type}`;

/**
 * "Pozovi konobara". One open call per visit (enforced by the unique `openKey`), plus a cooldown
 * after a call was handled, so a table cannot spam the waiter.
 */
export async function callWaiter(customer: CustomerContext, input: CallWaiterInput) {
  rateLimit(`call:${customer.customerSessionId}`, 5, 60_000);
  const settings = await getSettingsOrThrow(customer.restaurantId);

  const open = await db.serviceRequest.findUnique({
    where: { openKey: openKey(customer.tableSessionId, "CALL_WAITER") },
  });
  if (open) return { id: open.id, duplicate: true };

  const last = await db.serviceRequest.findFirst({
    where: { tableSessionId: customer.tableSessionId, type: "CALL_WAITER" },
    orderBy: { createdAt: "desc" },
  });
  const cooldownMs = settings.serviceRequestCooldownSeconds * 1000;
  if (last && Date.now() - last.createdAt.getTime() < cooldownMs) {
    throw new AppError("RATE_LIMITED", "Konobar je nedavno pozvan. Molimo sačekajte trenutak.");
  }

  try {
    const request = await db.serviceRequest.create({
      data: {
        restaurantId: customer.restaurantId,
        tableSessionId: customer.tableSessionId,
        type: "CALL_WAITER",
        reason: input.reason,
        note: input.note?.trim() || null,
        openKey: openKey(customer.tableSessionId, "CALL_WAITER"),
        customerSessionId: customer.customerSessionId,
      },
    });
    await db.tableSession.update({
      where: { id: customer.tableSessionId },
      data: { lastActivityAt: new Date() },
    });
    return { id: request.id, duplicate: false };
  } catch (error) {
    if (isUniqueViolation(error)) {
      const existing = await db.serviceRequest.findUnique({
        where: { openKey: openKey(customer.tableSessionId, "CALL_WAITER") },
      });
      if (existing) return { id: existing.id, duplicate: true };
    }
    throw error;
  }
}

/**
 * "Zatraži račun". The customer chooses cash or card; repeated requests just update the method.
 * No online payment is processed.
 */
export async function requestBill(customer: CustomerContext, input: BillRequestInput) {
  rateLimit(`bill:${customer.customerSessionId}`, 5, 60_000);
  return db.$transaction(async (tx) => {
    const bill = await tx.bill.findUnique({
      where: { tableSessionId: customer.tableSessionId },
      include: { tableSession: { include: { orders: { select: { status: true, totalMinor: true } } } } },
    });
    if (!bill || bill.restaurantId !== customer.restaurantId) throw notFound("Račun");
    if (bill.status === "PAID") throw new AppError("ALREADY_PAID", "Račun je već plaćen.");
    const total = calculateBillTotal(bill.tableSession.orders);
    if (total === 0) {
      throw new AppError("CONFLICT", "Još nemate potvrđenih narudžbi za naplatu.");
    }
    const now = new Date();
    await tx.bill.update({
      where: { id: bill.id },
      data: { status: "PAYMENT_REQUESTED", requestedPaymentMethod: input.paymentMethod, requestedAt: now },
    });
    const key = openKey(customer.tableSessionId, "BILL");
    const existing = await tx.serviceRequest.findUnique({ where: { openKey: key } });
    if (existing) {
      await tx.serviceRequest.update({
        where: { id: existing.id },
        data: { paymentMethod: input.paymentMethod },
      });
      return { id: existing.id, duplicate: true, totalMinor: total };
    }
    const request = await tx.serviceRequest.create({
      data: {
        restaurantId: customer.restaurantId,
        tableSessionId: customer.tableSessionId,
        type: "BILL",
        paymentMethod: input.paymentMethod,
        openKey: key,
        customerSessionId: customer.customerSessionId,
      },
    });
    await tx.tableSession.update({ where: { id: customer.tableSessionId }, data: { lastActivityAt: now } });
    return { id: request.id, duplicate: false, totalMinor: total };
  });
}

/** Waiter marks a request as handled. Resolving a bill request re-opens the bill. */
export async function resolveServiceRequest(ctx: StaffContext, requestId: string) {
  return db.$transaction(async (tx) => {
    const request = await tx.serviceRequest.findFirst({
      where: { id: requestId, restaurantId: ctx.restaurantId },
    });
    if (!request) throw notFound("Zahtjev");
    if (request.status !== "OPEN") return { id: request.id, status: request.status };
    await tx.serviceRequest.update({
      where: { id: request.id },
      data: { status: "RESOLVED", openKey: null, resolvedAt: new Date(), resolvedByUserId: ctx.userId },
    });
    if (request.type === "BILL") {
      await tx.bill.updateMany({
        where: { tableSessionId: request.tableSessionId, restaurantId: ctx.restaurantId, status: "PAYMENT_REQUESTED" },
        data: { status: "OPEN" },
      });
    }
    return { id: request.id, status: "RESOLVED" as const };
  });
}
