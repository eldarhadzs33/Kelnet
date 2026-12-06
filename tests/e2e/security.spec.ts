import { expect, test, type APIRequestContext } from "@playwright/test";
import { addToCart, phone, productId, scan, sql, staffPage, uuid } from "./helpers";

async function openVisit(restaurantSlug: string, tableNumber: number) {
  const [row] = await sql<{ id: string; billId: string; tableId: string }>(
    `SELECT s.id, b.id AS "billId", t.id AS "tableId"
       FROM "TableSession" s
       JOIN "Table" t ON t.id = s."tableId"
       JOIN "Restaurant" r ON r.id = s."restaurantId"
       JOIN "Bill" b ON b."tableSessionId" = s.id
      WHERE r.slug = $1 AND t.number = $2 AND s.status = 'OPEN'`,
    [restaurantSlug, tableNumber],
  );
  if (!row) throw new Error(`no open visit at ${restaurantSlug}#${tableNumber}`);
  return row;
}

const countOrders = async (tableSessionId: string) =>
  Number(
    (await sql<{ n: string }>(`SELECT count(*) AS n FROM "Order" WHERE "tableSessionId" = $1`, [tableSessionId]))[0]!.n,
  );

const post = (request: APIRequestContext, url: string, data: unknown = {}) => request.post(url, { data });

test("pages are guarded by sign-in, role and module", async ({ browser }) => {
  const anon = await browser.newContext();
  const page = await anon.newPage();
  await page.goto("/manager");
  await expect(page).toHaveURL(/\/login\?next=%2Fmanager/);
  const api = await page.request.get("/api/manager/tables");
  expect(api.status()).toBe(401);
  await anon.close();

  // A waiter is sent back to their own screen.
  const waiter = await staffPage(browser, "waiter@central.test");
  await waiter.goto("/manager");
  await expect(waiter).toHaveURL(/\/waiter$/);
  await waiter.goto("/admin");
  await expect(waiter).toHaveURL(/\/waiter$/);
  expect((await waiter.request.get("/api/manager/tables")).status()).toBe(403);
  await waiter.context().close();

  // Urban Lounge has no kitchen screen: the page says so instead of showing a board.
  const manager = await staffPage(browser, "manager@urban.test");
  await manager.goto("/kitchen");
  await expect(manager.getByText("Kuhinjski modul nije aktivan")).toBeVisible();
  await manager.context().close();
});

test("a repeated order submission creates one order, and another restaurant cannot touch it", async ({ browser }) => {
  const guestCtx = await phone(browser);
  const guest = await guestCtx.newPage();
  await scan(guest, "cafe-central", 10);
  const visit = await openVisit("cafe-central", 10);

  // The same submission sent twice at once (double tap, flaky network retry).
  const body = {
    idempotencyKey: uuid(),
    items: [{ productId: await productId("cafe-central", "espresso"), quantity: 2 }],
  };
  const [a, b] = await Promise.all([
    post(guest.request, "/api/r/cafe-central/orders", body),
    post(guest.request, "/api/r/cafe-central/orders", body),
  ]);
  expect(a.ok(), await a.text()).toBe(true);
  expect(b.ok(), await b.text()).toBe(true);
  const [first, second] = [await a.json(), await b.json()];
  expect(first.id).toBe(second.id);
  expect(await countOrders(visit.id)).toBe(1);

  // The guest's Café Central session does not let them order at Urban Lounge.
  const elsewhere = await post(guest.request, "/api/r/urban-lounge/orders", {
    idempotencyKey: uuid(),
    items: [{ productId: await productId("urban-lounge", "espresso"), quantity: 1 }],
  });
  expect(elsewhere.status()).toBe(401);

  // Urban Lounge staff cannot read or act on Café Central's table and order.
  const urban = await staffPage(browser, "waiter@urban.test");
  expect((await urban.request.get(`/api/staff/tables/${visit.tableId}`)).status()).toBe(404);
  expect((await post(urban.request, `/api/staff/orders/${first.id}/accept`)).status()).toBe(404);
  expect((await post(urban.request, `/api/staff/bills/${visit.billId}/confirm`, { method: "CASH" })).status()).toBe(
    404,
  );
  const [order] = await sql<{ status: string }>(`SELECT status FROM "Order" WHERE id = $1`, [first.id]);
  expect(order?.status).toBe("PENDING");

  await urban.context().close();
  await guestCtx.close();
});

test("a bill can be paid only once, even when confirmed twice at the same moment", async ({ browser }) => {
  const guestCtx = await phone(browser);
  const guest = await guestCtx.newPage();
  await scan(guest, "urban-lounge", 6);
  const visit = await openVisit("urban-lounge", 6);
  const placed = await post(guest.request, "/api/r/urban-lounge/orders", {
    idempotencyKey: uuid(),
    items: [{ productId: await productId("urban-lounge", "cappuccino"), quantity: 1 }],
  });
  expect(placed.ok(), await placed.text()).toBe(true);
  const { id } = await placed.json();

  const waiter = await staffPage(browser, "waiter@urban.test");
  for (const [action, data] of [
    ["accept", {}],
    ["station", { station: "WAITER", action: "READY" }],
    ["deliver", {}],
  ] as const) {
    const res = await post(waiter.request, `/api/staff/orders/${id}/${action}`, data);
    expect(res.ok(), `${action}: ${await res.text()}`).toBe(true);
  }

  const confirm = () => post(waiter.request, `/api/staff/bills/${visit.billId}/confirm`, { method: "CASH" });
  const statuses = (await Promise.all([confirm(), confirm()])).map((r) => r.status()).sort();
  expect(statuses).toEqual([200, 409]);

  const payments = await sql<{ n: string }>(`SELECT count(*) AS n FROM "Payment" WHERE "billId" = $1`, [visit.billId]);
  expect(Number(payments[0]!.n)).toBe(1);
  // The guest is still on the menu: it switches to the closed-visit notice.
  await expect(guest.getByText("Posjeta je zatvorena")).toBeVisible();

  await waiter.context().close();
  await guestCtx.close();
});

test("an expired guest session cannot order until the QR code is scanned again", async ({ browser }) => {
  const guestCtx = await phone(browser);
  const guest = await guestCtx.newPage();
  await scan(guest, "cafe-central", 11);
  const visit = await openVisit("cafe-central", 11);
  await addToCart(guest, "Espresso");
  await guest.getByRole("link", { name: /Pregledaj korpu/ }).click();
  await expect(guest).toHaveURL(/\/cart/);

  // The session runs out while the guest is looking at the cart.
  await sql(`UPDATE "CustomerSession" SET "expiresAt" = now() - interval '1 minute' WHERE "tableSessionId" = $1`, [
    visit.id,
  ]);
  await guest.getByRole("button", { name: /Pošalji narudžbu/ }).click();
  await expect(guest.getByText(/sesija je istekla/i).first()).toBeVisible();
  expect(await countOrders(visit.id)).toBe(0);

  // Scanning the table again starts a fresh session on the same visit.
  await scan(guest, "cafe-central", 11);
  await guest.getByRole("link", { name: /Pregledaj korpu/ }).click();
  await guest.getByRole("button", { name: /Pošalji narudžbu/ }).click();
  await expect(guest).toHaveURL(/\/order/);
  await expect(guest.getByText("Narudžba poslana").first()).toBeVisible();
  expect(await countOrders(visit.id)).toBe(1);

  await guestCtx.close();
});
