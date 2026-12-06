import { expect, test } from "@playwright/test";
import { addToCart, phone, scan, staffPage, submitCart } from "./helpers";

test("Urban Lounge: without kitchen and bar screens the waiter prepares and serves", async ({ browser }) => {
  const guestCtx = await phone(browser);
  const guest = await guestCtx.newPage();
  await scan(guest, "urban-lounge", 2);
  await addToCart(guest, "Cappuccino");
  await addToCart(guest, "Nachos");
  await submitCart(guest);

  const waiter = await staffPage(browser, "waiter@urban.test");
  await waiter.getByRole("button", { name: "Sto 2", exact: true }).click();
  const sheet = waiter.getByRole("dialog", { name: "Sto 2" });
  await sheet.getByRole("button", { name: "Prihvati" }).click();
  await sheet.getByRole("button", { name: "Moje stavke spremne" }).click();
  await expect(guest.getByText("Spremna").first()).toBeVisible();
  await sheet.getByRole("button", { name: "Dostavljeno" }).click();

  // Cash payment straight from the waiter (the guest did not ask for the bill).
  await sheet.getByRole("button", { name: "Potvrdi plaćanje" }).click();
  const pay = waiter.getByRole("dialog", { name: /Potvrdi plaćanje, sto 2/ });
  await pay.getByText("Gotovina").click();
  await pay.getByRole("button", { name: /Naplaćeno/ }).click();
  await expect(guest.getByRole("heading", { name: "Hvala na posjeti!" })).toBeVisible();

  await guestCtx.close();
  await waiter.context().close();
});
