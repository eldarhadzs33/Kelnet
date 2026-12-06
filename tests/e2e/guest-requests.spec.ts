import { expect, test } from "@playwright/test";
import { addToCart, phone, scan, sql, staffPage, submitCart } from "./helpers";

test("a guest calls the waiter and orders again in the same visit, and one bill covers both orders", async ({
  browser,
}) => {
  const guestCtx = await phone(browser);
  const guest = await guestCtx.newPage();
  await scan(guest, "urban-lounge", 9);
  await addToCart(guest, "Cappuccino");
  await submitCart(guest);

  // Call the waiter with a reason and a note.
  await guest.getByRole("button", { name: "Pozovi konobara" }).first().click();
  const call = guest.getByRole("dialog", { name: "Pozovi konobara" });
  await call.getByText("Pitanje o meniju").click();
  await call.getByLabel("Napomena (nije obavezno)").fill("Imate li bezlaktozno mlijeko?");
  await call.getByRole("button", { name: "Pozovi konobara" }).click();
  await expect(guest.getByRole("button", { name: /Konobar je pozvan u/ })).toBeVisible();

  // The waiter sees the call with its reason, and it stays until handled.
  const waiter = await staffPage(browser, "waiter@urban.test");
  const callAlert = waiter
    .getByRole("listitem")
    .filter({ hasText: "Sto 9" })
    .filter({ hasText: "Gost poziva konobara" });
  await expect(callAlert).toContainText("Pitanje o meniju: Imate li bezlaktozno mlijeko?");
  await callAlert.getByRole("button", { name: "Riješeno" }).click();
  await expect(callAlert).toHaveCount(0);
  await expect(guest.getByRole("button", { name: "Pozovi konobara" }).first()).toBeEnabled();

  // Accept the first order, then the guest orders more from the same visit.
  await waiter.getByRole("button", { name: "Sto 9", exact: true }).click();
  const sheet = waiter.getByRole("dialog", { name: "Sto 9" });
  await sheet.getByRole("button", { name: "Prihvati" }).click();
  await expect(guest.getByText("Narudžba prihvaćena").first()).toBeVisible();

  await guest.getByRole("link", { name: "Naruči još" }).click();
  await expect(guest).toHaveURL(/\/menu/);
  await addToCart(guest, "Nachos");
  await submitCart(guest);
  await sheet.getByRole("button", { name: "Prihvati" }).click();

  // Both orders are on the guest's page and on one bill: 3,00 + 7,00 KM.
  await expect(guest.getByRole("article")).toHaveCount(2);
  await expect(guest.getByText("10,00 KM").first()).toBeVisible();
  const rows = await sql<{ orders: string; sessions: string; bills: string }>(
    `SELECT count(o.id) AS orders, count(DISTINCT o."tableSessionId") AS sessions, count(DISTINCT b.id) AS bills
       FROM "Order" o
       JOIN "TableSession" s ON s.id = o."tableSessionId"
       JOIN "Table" t ON t.id = s."tableId"
       JOIN "Restaurant" r ON r.id = t."restaurantId"
       JOIN "Bill" b ON b."tableSessionId" = s.id
      WHERE r.slug = 'urban-lounge' AND t.number = 9 AND s.status = 'OPEN'`,
  );
  expect(rows[0]).toEqual({ orders: "2", sessions: "1", bills: "1" });

  await waiter.context().close();
  await guestCtx.close();
});
