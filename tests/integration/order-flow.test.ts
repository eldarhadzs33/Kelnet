import { describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { submitCustomerOrder } from "@/server/services/order.service";
import {
  acceptOrder,
  deliverOrder,
  rejectOrder,
  updateItemStatus,
  updateStationItems,
} from "@/server/services/order.service";
import { requireCustomer } from "@/server/services/customer-session.service";
import { requestBill } from "@/server/services/service-request.service";
import { confirmPayment } from "@/server/services/billing.service";
import { getStationBoard } from "@/server/services/preparation.service";
import { billOf, codeOf, guest, key, line, product, staff } from "./helpers";

describe("Café Central: guest → waiter → kitchen and bar → payment", () => {
  it("runs a complete visit and frees the table", async () => {
    const { token, customer } = await guest("cafe-central", 1);
    const espresso = await product("cafe-central", "espresso");
    const burger = await product("cafe-central", "cheeseburger");
    const [waiter, kitchen, bar] = await Promise.all([
      staff("waiter@central.test"),
      staff("kitchen@central.test"),
      staff("bar@central.test"),
    ]);

    const order = await submitCustomerOrder(customer, {
      idempotencyKey: key(),
      items: [line(espresso.id, 2), line(burger.id, 1, "Bez luka")],
    });
    const stored = await db.order.findUniqueOrThrow({ where: { id: order.id }, include: { items: true } });
    expect(stored.status).toBe("PENDING");
    expect(stored.totalMinor).toBe(espresso.priceMinor * 2 + burger.priceMinor);

    // Nothing reaches the kitchen before the waiter approves.
    expect((await getStationBoard(kitchen, "KITCHEN")).tickets.some((t) => t.orderId === order.id)).toBe(false);

    await acceptOrder(waiter, order.id);
    const items = await db.orderItem.findMany({ where: { orderId: order.id } });
    const burgerItem = items.find((i) => i.productId === burger.id)!;
    const espressoItem = items.find((i) => i.productId === espresso.id)!;
    expect(burgerItem).toMatchObject({ station: "KITCHEN", status: "QUEUED", note: "Bez luka" });
    expect(espressoItem).toMatchObject({ station: "BAR", status: "QUEUED" });

    const kitchenTicket = (await getStationBoard(kitchen, "KITCHEN")).tickets.find((t) => t.orderId === order.id);
    expect(kitchenTicket?.items.map((i) => i.id)).toEqual([burgerItem.id]);
    const barTicket = (await getStationBoard(bar, "BAR")).tickets.find((t) => t.orderId === order.id);
    expect(barTicket?.items.map((i) => i.id)).toEqual([espressoItem.id]);

    // Each station only touches its own items.
    expect(await codeOf(updateItemStatus(kitchen, espressoItem.id, "READY"))).toBe("FORBIDDEN");
    expect(await codeOf(updateItemStatus(bar, burgerItem.id, "READY"))).toBe("FORBIDDEN");

    await updateItemStatus(kitchen, burgerItem.id, "IN_PROGRESS");
    expect((await updateItemStatus(kitchen, burgerItem.id, "READY")).orderStatus).toBe("IN_PREPARATION");
    expect(await codeOf(deliverOrder(waiter, order.id))).toBe("INVALID_TRANSITION");
    expect((await updateStationItems(bar, order.id, "BAR", "READY")).orderStatus).toBe("READY");

    await deliverOrder(waiter, order.id);

    const bill = await requestBill(customer, { paymentMethod: "CARD" });
    expect(bill.totalMinor).toBe(stored.totalMinor);
    const { id: billId } = await billOf(customer.tableSessionId);
    await confirmPayment(waiter, billId, { expectedTotalMinor: stored.totalMinor });

    const paid = await db.bill.findUniqueOrThrow({ where: { id: billId }, include: { payment: true } });
    expect(paid.status).toBe("PAID");
    expect(paid.totalMinor).toBe(stored.totalMinor);
    expect(paid.payment).toMatchObject({
      method: "CARD",
      amountMinor: stored.totalMinor,
      receivedByUserId: waiter.userId,
    });

    const visit = await db.tableSession.findUniqueOrThrow({ where: { id: customer.tableSessionId } });
    expect(visit.status).toBe("CLOSED");
    expect(visit.activeTableKey).toBeNull();

    // The guest's phone is logged out; the next scan starts a new visit.
    expect(await codeOf(requireCustomer("cafe-central", token))).toBe("SESSION_EXPIRED");
    const next = await guest("cafe-central", 1);
    expect(next.customer.tableSessionId).not.toBe(customer.tableSessionId);

    const history = await db.orderStatusHistory.findMany({
      where: { orderId: order.id },
      orderBy: { createdAt: "asc" },
    });
    expect(history.map((h) => h.toStatus)).toEqual(["PENDING", "ACCEPTED", "IN_PREPARATION", "READY", "DELIVERED"]);
  });

  it("does not bill rejected orders", async () => {
    const { customer } = await guest("cafe-central", 8);
    const waiter = await staff("waiter@central.test");
    const espresso = await product("cafe-central", "espresso");
    const a = await submitCustomerOrder(customer, { idempotencyKey: key(), items: [line(espresso.id, 1)] });
    const b = await submitCustomerOrder(customer, { idempotencyKey: key(), items: [line(espresso.id, 3)] });
    await rejectOrder(waiter, a.id, "Duplirana narudžba");
    await acceptOrder(waiter, b.id);
    const bill = await requestBill(customer, { paymentMethod: "CASH" });
    expect(bill.totalMinor).toBe(espresso.priceMinor * 3);
    const rejected = await db.order.findUniqueOrThrow({ where: { id: a.id }, include: { items: true } });
    expect(rejected.rejectionReason).toBe("Duplirana narudžba");
    expect(rejected.items.every((i) => i.status === "CANCELLED")).toBe(true);
  });
});

describe("Urban Lounge: no kitchen or bar screens, the waiter does everything", () => {
  it("routes every item to the waiter and completes the visit", async () => {
    const { customer } = await guest("urban-lounge", 1);
    const waiter = await staff("waiter@urban.test");
    const cappuccino = await product("urban-lounge", "cappuccino"); // BAR product
    const nachos = await product("urban-lounge", "nachos"); // KITCHEN product
    const order = await submitCustomerOrder(customer, {
      idempotencyKey: key(),
      items: [line(cappuccino.id, 1), line(nachos.id, 1)],
    });
    await acceptOrder(waiter, order.id);
    const items = await db.orderItem.findMany({ where: { orderId: order.id } });
    expect(items.map((i) => i.station)).toEqual(["WAITER", "WAITER"]);
    expect(items.map((i) => i.productStation).sort()).toEqual(["BAR", "KITCHEN"]);

    expect((await updateStationItems(waiter, order.id, "WAITER", "READY")).orderStatus).toBe("READY");
    await deliverOrder(waiter, order.id);
    await requestBill(customer, { paymentMethod: "CASH" });
    const { id } = await billOf(customer.tableSessionId);
    await confirmPayment(waiter, id, {});
    const paid = await db.bill.findUniqueOrThrow({ where: { id }, include: { payment: true } });
    expect(paid.payment?.method).toBe("CASH");
    expect(paid.payment?.amountMinor).toBe(cappuccino.priceMinor + nachos.priceMinor);
  });
});
