import { expect, test } from "@playwright/test";
import { addToCart, phone, scan, sql, staffPage, submitCart } from "./helpers";

test("Café Central: guest phone, waiter, kitchen and bar on separate devices", async ({ browser }) => {
  // Guest scans table 3 and orders a burger (kitchen) and two espressos (bar).
  const guestCtx = await phone(browser);
  const guest = await guestCtx.newPage();
  await scan(guest, "cafe-central", 3);
  await addToCart(guest, "Cheeseburger");
  await addToCart(guest, "Espresso", 2);
  await submitCart(guest);
  await expect(guest.getByText("Narudžba poslana")).toBeVisible();

  // Waiter sees the new order on table 3 and accepts it.
  const waiter = await staffPage(browser, "waiter@central.test");
  await expect(waiter).toHaveURL(/\/waiter/);
  await waiter.getByRole("button", { name: "Sto 3", exact: true }).click();
  const sheet = waiter.getByRole("dialog", { name: "Sto 3" });
  await sheet.getByRole("button", { name: "Prihvati" }).click();
  await expect(guest.getByText("Narudžba prihvaćena")).toBeVisible();

  // Kitchen gets only the burger, bar only the espressos.
  const kitchen = await staffPage(browser, "kitchen@central.test");
  await expect(kitchen).toHaveURL(/\/kitchen/);
  const kitchenTicket = kitchen.locator("li.ticket").filter({ hasText: "Sto 3" });
  await expect(kitchenTicket).toContainText("Cheeseburger");
  await expect(kitchenTicket).not.toContainText("Espresso");

  const bar = await staffPage(browser, "bar@central.test");
  await expect(bar).toHaveURL(/\/bar/);
  const barTicket = bar.locator("li.ticket").filter({ hasText: "Sto 3" });
  await expect(barTicket).toContainText("Espresso");
  await expect(barTicket).not.toContainText("Cheeseburger");

  // Bar starts and finishes first: the order stays in preparation until the kitchen is done too.
  await barTicket.getByRole("button", { name: "Počni pripremu", exact: true }).click();
  await expect(guest.getByText("U pripremi").first()).toBeVisible();
  await barTicket.getByRole("button", { name: "Sve spremno", exact: true }).click();
  await expect(barTicket).toContainText("Čeka konobara");
  await expect(kitchenTicket).toContainText("Šank: 1/1 spremno");
  await expect(guest.getByText("U pripremi").first()).toBeVisible();
  await kitchenTicket.getByRole("button", { name: "Počni pripremu", exact: true }).click();
  await kitchenTicket.getByRole("button", { name: "Sve spremno", exact: true }).click();
  await expect(guest.getByText("Spremna").first()).toBeVisible();

  // Waiter delivers; guest asks for the bill and pays by card.
  await sheet.getByRole("button", { name: "Dostavljeno" }).click();
  await expect(guest.getByText("Dostavljena").first()).toBeVisible();
  await guest.getByRole("button", { name: "Zatraži račun" }).first().click();
  const billDialog = guest.getByRole("dialog", { name: "Zatraži račun" });
  await billDialog.getByText("Kartica").click();
  await billDialog.getByRole("button", { name: "Zatraži račun" }).click();
  await expect(guest.getByRole("button", { name: /Račun zatražen \(Kartica\)/ })).toBeVisible();

  await expect(sheet.getByText(/Gost traži račun, kartica/)).toBeVisible();
  await sheet.getByRole("button", { name: "Potvrdi plaćanje" }).click();
  const pay = waiter.getByRole("dialog", { name: /Potvrdi plaćanje, sto 3/ });
  await pay.getByRole("button", { name: /Naplaćeno/ }).click();

  // The visit is closed for the guest and the table is free again.
  await expect(guest.getByRole("heading", { name: "Hvala na posjeti!" })).toBeVisible();
  const [visit] = await sql<{ status: string; method: string }>(
    `SELECT ts.status, p.method FROM "TableSession" ts
       JOIN "Table" t ON t.id = ts."tableId" JOIN "Restaurant" r ON r.id = t."restaurantId"
       JOIN "Bill" b ON b."tableSessionId" = ts.id JOIN "Payment" p ON p."billId" = b.id
      WHERE r.slug = 'cafe-central' AND t.number = 3 ORDER BY ts."openedAt" DESC LIMIT 1`,
  );
  expect(visit).toEqual({ status: "CLOSED", method: "CARD" });

  await guestCtx.close();
  await waiter.context().close();
  await kitchen.context().close();
  await bar.context().close();
});
