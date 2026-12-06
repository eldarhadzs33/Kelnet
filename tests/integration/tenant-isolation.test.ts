import { describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { acceptOrder, submitCustomerOrder, updateItemStatus } from "@/server/services/order.service";
import { confirmPayment } from "@/server/services/billing.service";
import { setProductAvailability, getStationBoard } from "@/server/services/preparation.service";
import { listMenuForManager, setProductArchived } from "@/server/services/menu.service";
import { joinTable, requireCustomer } from "@/server/services/customer-session.service";
import { rotateQrToken } from "@/server/services/table.service";
import { billOf, codeOf, guest, key, line, product, staff, table } from "./helpers";

describe("tenant isolation (Café Central vs Urban Lounge)", () => {
  it("hides one restaurant's orders, items, bills and products from the other's staff", async () => {
    const { customer } = await guest("cafe-central", 5);
    const espresso = await product("cafe-central", "espresso");
    const order = await submitCustomerOrder(customer, { idempotencyKey: key(), items: [line(espresso.id)] });
    const item = await db.orderItem.findFirstOrThrow({ where: { orderId: order.id } });
    const bill = await billOf(customer.tableSessionId);
    const centralTable = await table("cafe-central", 5);

    const urbanManager = await staff("manager@urban.test");
    const urbanWaiter = await staff("waiter@urban.test");

    expect(await codeOf(acceptOrder(urbanWaiter, order.id))).toBe("NOT_FOUND");
    expect(await codeOf(updateItemStatus(urbanManager, item.id, "READY"))).toBe("NOT_FOUND");
    expect(await codeOf(confirmPayment(urbanManager, bill.id, { method: "CASH" }))).toBe("NOT_FOUND");
    expect(await codeOf(setProductAvailability(urbanManager, espresso.id, false))).toBe("NOT_FOUND");
    expect(await codeOf(setProductArchived(urbanManager, espresso.id, true))).toBe("NOT_FOUND");
    expect(await codeOf(rotateQrToken(urbanManager, centralTable.id))).toBe("NOT_FOUND");

    // Nothing changed on the Central side.
    expect((await db.order.findUniqueOrThrow({ where: { id: order.id } })).status).toBe("PENDING");
    expect((await db.product.findUniqueOrThrow({ where: { id: espresso.id } })).available).toBe(true);
  });

  it("never lists another tenant's data", async () => {
    const urbanManager = await staff("manager@urban.test");
    const urbanId = urbanManager.restaurantId;
    const menu = await listMenuForManager(urbanManager);
    const productIds = menu.categories.flatMap((c) => c.products.map((p) => p.id));
    const foreign = await db.product.count({ where: { id: { in: productIds }, restaurantId: { not: urbanId } } });
    expect(productIds.length).toBeGreaterThan(0);
    expect(foreign).toBe(0);
    const board = await getStationBoard(urbanManager, "WAITER");
    const orderIds = board.tickets.map((t) => t.orderId);
    expect(await db.order.count({ where: { id: { in: orderIds }, restaurantId: { not: urbanId } } })).toBe(0);
  });

  it("does not accept a QR code or a guest session under another restaurant's address", async () => {
    const centralTable = await table("cafe-central", 6);
    expect(await codeOf(joinTable({ slug: "urban-lounge", qrToken: centralTable.qrToken, ip: "t1" }))).toBe(
      "NOT_FOUND",
    );
    const { token } = await guest("cafe-central", 6);
    expect(await codeOf(requireCustomer("urban-lounge", token))).toBe("SESSION_EXPIRED");
  });

  it("refuses products of another restaurant inside an order", async () => {
    const { customer } = await guest("cafe-central", 7);
    const urbanMojito = await product("urban-lounge", "mojito");
    expect(await codeOf(submitCustomerOrder(customer, { idempotencyKey: key(), items: [line(urbanMojito.id)] }))).toBe(
      "PRODUCT_UNAVAILABLE",
    );
  });

  it("is enforced by the database too: no cross-tenant links", async () => {
    const urban = await db.restaurant.findUniqueOrThrow({ where: { slug: "urban-lounge" } });
    const centralCategory = await db.category.findFirstOrThrow({ where: { restaurant: { slug: "cafe-central" } } });
    await expect(
      db.product.create({
        data: {
          restaurantId: urban.id,
          categoryId: centralCategory.id,
          name: "Uljez",
          slug: `uljez-${Date.now()}`,
          priceMinor: 100,
          station: "WAITER",
        },
      }),
    ).rejects.toThrow();
  });
});
