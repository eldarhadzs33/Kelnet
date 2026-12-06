import { afterAll, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import {
  acceptOrder,
  cancelCustomerOrder,
  submitCustomerOrder,
  updateItemStatus,
} from "@/server/services/order.service";
import { joinTable, requireCustomer } from "@/server/services/customer-session.service";
import { callWaiter } from "@/server/services/service-request.service";
import { setRestaurantModule } from "@/server/services/restaurant.service";
import { admin, codeOf, guest, key, line, product, staff, table } from "./helpers";

const restaurantId = async (slug: string) => (await db.restaurant.findUniqueOrThrow({ where: { slug } })).id;

describe("modules (feature flags)", () => {
  afterAll(async () => {
    // Restore the seeded module state for other test files.
    const a = await admin();
    await setRestaurantModule(a, await restaurantId("urban-lounge"), "KITCHEN_DISPLAY", false);
    await setRestaurantModule(a, await restaurantId("cafe-central"), "KITCHEN_DISPLAY", true);
  });

  it("refuses to enable a planned module", async () => {
    const a = await admin();
    const urban = await restaurantId("urban-lounge");
    expect(await codeOf(setRestaurantModule(a, urban, "RESERVATIONS", true))).toBe("FORBIDDEN");
    const row = await db.restaurantModule.findUnique({
      where: { restaurantId_module: { restaurantId: urban, module: "RESERVATIONS" } },
    });
    expect(row?.enabled ?? false).toBe(false);
  });

  it("routes food to the kitchen as soon as the kitchen module is switched on", async () => {
    const a = await admin();
    const urban = await restaurantId("urban-lounge");
    await setRestaurantModule(a, urban, "KITCHEN_DISPLAY", true);
    const { customer } = await guest("urban-lounge", 3);
    const nachos = await product("urban-lounge", "nachos");
    const cappuccino = await product("urban-lounge", "cappuccino");
    const order = await submitCustomerOrder(customer, {
      idempotencyKey: key(),
      items: [line(nachos.id), line(cappuccino.id)],
    });
    await acceptOrder(await staff("waiter@urban.test"), order.id);
    const items = await db.orderItem.findMany({ where: { orderId: order.id } });
    expect(items.find((i) => i.productId === nachos.id)?.station).toBe("KITCHEN");
    expect(items.find((i) => i.productId === cappuccino.id)?.station).toBe("WAITER"); // bar still off
    const log = await db.auditLog.findFirst({
      where: { restaurantId: urban, action: "module.enable" },
      orderBy: { createdAt: "desc" },
    });
    expect(log?.metadata).toMatchObject({ module: "KITCHEN_DISPLAY" });
  });

  it("hands kitchen items to the waiter when the kitchen module is switched off", async () => {
    const { customer } = await guest("cafe-central", 16);
    const burger = await product("cafe-central", "cheeseburger");
    const order = await submitCustomerOrder(customer, { idempotencyKey: key(), items: [line(burger.id)] });
    await acceptOrder(await staff("waiter@central.test"), order.id);
    const item = await db.orderItem.findFirstOrThrow({ where: { orderId: order.id } });
    expect(item.station).toBe("KITCHEN");

    await setRestaurantModule(await admin(), await restaurantId("cafe-central"), "KITCHEN_DISPLAY", false);
    // Contexts are rebuilt per request, so the new module state applies immediately.
    expect(await codeOf(updateItemStatus(await staff("kitchen@central.test"), item.id, "READY"))).toBe("FORBIDDEN");
    expect(await codeOf(updateItemStatus(await staff("waiter@central.test"), item.id, "READY"))).toBe("OK");
  });
});

describe("guest guard rails", () => {
  it("rejects ordering with an expired device session", async () => {
    const { token, customer } = await guest("cafe-central", 17);
    await db.customerSession.update({
      where: { id: customer.customerSessionId },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    expect(await codeOf(requireCustomer("cafe-central", token))).toBe("SESSION_EXPIRED");
  });

  it("rejects an unknown or rotated QR code", async () => {
    expect(await codeOf(joinTable({ slug: "cafe-central", qrToken: "nepostojeci-kod", ip: "t2" }))).toBe("NOT_FOUND");
  });

  it("rejects unavailable products and quantities above the restaurant limit", async () => {
    const { customer } = await guest("cafe-central", 18);
    const salep = await product("cafe-central", "salep"); // seeded as unavailable
    const espresso = await product("cafe-central", "espresso");
    const settings = await db.restaurantSettings.findUniqueOrThrow({ where: { restaurantId: customer.restaurantId } });
    expect(await codeOf(submitCustomerOrder(customer, { idempotencyKey: key(), items: [line(salep.id)] }))).toBe(
      "PRODUCT_UNAVAILABLE",
    );
    expect(
      await codeOf(
        submitCustomerOrder(customer, {
          idempotencyKey: key(),
          items: [line(espresso.id, settings.maxItemQuantity + 1)],
        }),
      ),
    ).toBe("LIMIT_EXCEEDED");
  });

  it("caps how many orders may wait for approval at one table", async () => {
    const { customer } = await guest("cafe-central", 19);
    const espresso = await product("cafe-central", "espresso");
    const settings = await db.restaurantSettings.findUniqueOrThrow({ where: { restaurantId: customer.restaurantId } });
    for (let i = 0; i < settings.maxPendingOrdersPerSession; i++) {
      await submitCustomerOrder(customer, { idempotencyKey: key(), items: [line(espresso.id)] });
    }
    expect(await codeOf(submitCustomerOrder(customer, { idempotencyKey: key(), items: [line(espresso.id)] }))).toBe(
      "LIMIT_EXCEEDED",
    );
  });

  it("lets a guest withdraw an order only before the waiter accepts it", async () => {
    const { customer } = await guest("cafe-central", 20);
    const espresso = await product("cafe-central", "espresso");
    const a = await submitCustomerOrder(customer, { idempotencyKey: key(), items: [line(espresso.id)] });
    await cancelCustomerOrder(customer, a.id);
    expect((await db.order.findUniqueOrThrow({ where: { id: a.id } })).status).toBe("CANCELLED");
    const b = await submitCustomerOrder(customer, { idempotencyKey: key(), items: [line(espresso.id)] });
    await acceptOrder(await staff("waiter@central.test"), b.id);
    expect(await codeOf(cancelCustomerOrder(customer, b.id))).toBe("INVALID_TRANSITION");
  });

  it("does not create duplicate waiter calls", async () => {
    const { customer } = await guest("urban-lounge", 4);
    const first = await callWaiter(customer, { reason: "NEED_HELP" });
    const second = await callWaiter(customer, { reason: "NEED_HELP" });
    expect(second.duplicate).toBe(true);
    expect(second.id).toBe(first.id);
    expect(await db.serviceRequest.count({ where: { tableSessionId: customer.tableSessionId, status: "OPEN" } })).toBe(
      1,
    );
  });

  it("stops new visits when the restaurant turns QR ordering off", async () => {
    const urban = await restaurantId("urban-lounge");
    const t = await table("urban-lounge", 5);
    await db.restaurantSettings.update({ where: { restaurantId: urban }, data: { orderingEnabled: false } });
    try {
      const r = await joinTable({ slug: "urban-lounge", qrToken: t.qrToken, ip: "t3" });
      expect(r.status).toBe("ORDERING_DISABLED");
    } finally {
      await db.restaurantSettings.update({ where: { restaurantId: urban }, data: { orderingEnabled: true } });
    }
  });
});
