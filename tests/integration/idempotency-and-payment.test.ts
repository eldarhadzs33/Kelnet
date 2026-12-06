import { describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { acceptOrder, deliverOrder, submitCustomerOrder, updateStationItems } from "@/server/services/order.service";
import { confirmPayment } from "@/server/services/billing.service";
import type { CustomerContext } from "@/server/services/customer-session.service";
import { billOf, codeOf, guest, key, line, product, staff } from "./helpers";

async function deliveredVisit(tableNumber: number) {
  const { customer } = await guest("cafe-central", tableNumber);
  const waiter = await staff("waiter@central.test");
  const bar = await staff("bar@central.test");
  const espresso = await product("cafe-central", "espresso");
  const order = await submitCustomerOrder(customer, { idempotencyKey: key(), items: [line(espresso.id, 2)] });
  await acceptOrder(waiter, order.id);
  await updateStationItems(bar, order.id, "BAR", "READY");
  await deliverOrder(waiter, order.id);
  const bill = await billOf(customer.tableSessionId);
  return { customer, waiter, bill, total: espresso.priceMinor * 2 };
}

describe("idempotent order submission", () => {
  it("returns the same order when a submission is retried", async () => {
    const { customer } = await guest("cafe-central", 2);
    const espresso = await product("cafe-central", "espresso");
    const input = { idempotencyKey: key(), items: [line(espresso.id, 1)] };
    const first = await submitCustomerOrder(customer, input);
    const retry = await submitCustomerOrder(customer, input);
    expect(retry.id).toBe(first.id);
    expect(retry.duplicate).toBe(true);
    expect(await db.order.count({ where: { idempotencyKey: input.idempotencyKey } })).toBe(1);
  });

  it("creates exactly one order when the same request arrives in parallel (double tap)", async () => {
    const { customer } = await guest("cafe-central", 3);
    const cola = await product("cafe-central", "coca-cola");
    const input = { idempotencyKey: key(), items: [line(cola.id, 1)] };
    const results = await Promise.all(Array.from({ length: 4 }, () => submitCustomerOrder(customer, input)));
    expect(new Set(results.map((r) => r.id)).size).toBe(1);
    expect(await db.order.count({ where: { idempotencyKey: input.idempotencyKey } })).toBe(1);
  });

  it("gives distinct orders unique, increasing numbers", async () => {
    const { customer } = await guest("cafe-central", 4);
    const espresso = await product("cafe-central", "espresso");
    const a = await submitCustomerOrder(customer, { idempotencyKey: key(), items: [line(espresso.id)] });
    const b = await submitCustomerOrder(customer, { idempotencyKey: key(), items: [line(espresso.id)] });
    expect(b.orderNumber).toBeGreaterThan(a.orderNumber);
  });

  it("does not let another table reuse someone else's idempotency key", async () => {
    const one = await guest("cafe-central", 9);
    const two = await guest("cafe-central", 10);
    const espresso = await product("cafe-central", "espresso");
    const input = { idempotencyKey: key(), items: [line(espresso.id)] };
    await submitCustomerOrder(one.customer, input);
    expect(await codeOf(submitCustomerOrder(two.customer, input))).toBe("CONFLICT");
  });
});

describe("payment confirmation", () => {
  it("records exactly one payment when confirmed twice", async () => {
    const { waiter, bill, total } = await deliveredVisit(11);
    await confirmPayment(waiter, bill.id, { method: "CASH" });
    expect(await codeOf(confirmPayment(waiter, bill.id, { method: "CASH" }))).toBe("ALREADY_PAID");
    expect(await db.payment.count({ where: { billId: bill.id } })).toBe(1);
    expect((await db.bill.findUniqueOrThrow({ where: { id: bill.id } })).totalMinor).toBe(total);
  });

  it("lets only one of two simultaneous confirmations win", async () => {
    const { waiter, bill } = await deliveredVisit(12);
    const manager = await staff("manager@central.test");
    const results = await Promise.allSettled([
      confirmPayment(waiter, bill.id, { method: "CARD" }),
      confirmPayment(manager, bill.id, { method: "CARD" }),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await db.payment.count({ where: { billId: bill.id } })).toBe(1);
  });

  it("refuses payment while an order is still being prepared", async () => {
    const { customer } = await guest("cafe-central", 13);
    const waiter = await staff("waiter@central.test");
    const burger = await product("cafe-central", "cheeseburger");
    const order = await submitCustomerOrder(customer, { idempotencyKey: key(), items: [line(burger.id)] });
    const bill = await billOf(customer.tableSessionId);
    expect(await codeOf(confirmPayment(waiter, bill.id, { method: "CASH" }))).toBe("OPEN_ORDERS"); // pending
    await acceptOrder(waiter, order.id);
    expect(await codeOf(confirmPayment(waiter, bill.id, { method: "CASH" }))).toBe("OPEN_ORDERS"); // in the kitchen
  });

  it("refuses payment when the total changed since the waiter looked at it", async () => {
    const { waiter, bill, total } = await deliveredVisit(14);
    expect(await codeOf(confirmPayment(waiter, bill.id, { method: "CASH", expectedTotalMinor: total - 100 }))).toBe(
      "CONFLICT",
    );
    expect(await codeOf(confirmPayment(waiter, bill.id, { method: "CASH", expectedTotalMinor: total }))).toBe("OK");
  });

  it("rejects an order sent from a phone after the table was paid and closed", async () => {
    const { waiter, bill, customer } = await deliveredVisit(15);
    await confirmPayment(waiter, bill.id, { method: "CASH" });
    const espresso = await product("cafe-central", "espresso");
    // Stale context: the phone still holds the old session.
    const stale: CustomerContext = customer;
    expect(await codeOf(submitCustomerOrder(stale, { idempotencyKey: key(), items: [line(espresso.id)] }))).toBe(
      "SESSION_EXPIRED",
    );
  });
});
