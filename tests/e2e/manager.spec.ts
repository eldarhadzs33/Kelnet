import { expect, test } from "@playwright/test";
import { addToCart, phone, qrToken, scan, sql, staffPage, submitCart } from "./helpers";

test("manager adds a product and a table; the table's QR code works, and a new code retires the old one", async ({
  browser,
}) => {
  const stamp = Date.now().toString(36).slice(-5);
  const product = `Ledeni čaj ${stamp}`;
  const manager = await staffPage(browser, "manager@central.test");

  // New product in the first category (Kafa).
  await manager.goto("/manager/menu");
  await manager.getByRole("button", { name: "Novi proizvod" }).first().click();
  const dialog = manager.getByRole("dialog", { name: "Novi proizvod" });
  await dialog.getByLabel("Naziv").fill(product);
  await dialog.getByLabel("Opis").fill("Domaći, s limunom i mentom.");
  await dialog.getByLabel("Cijena (KM)").fill("4,20");
  await dialog.getByRole("button", { name: "Sačuvaj proizvod" }).click();
  await expect(dialog).toBeHidden();
  await expect(manager.getByText(product)).toBeVisible();

  // New table: the number is suggested, the card shows a QR code, PNG download works.
  await manager.goto("/manager/tables");
  await manager.getByRole("button", { name: "Novi sto" }).click();
  const tableDialog = manager.getByRole("dialog", { name: "Novi sto" });
  await expect(tableDialog.getByLabel("Broj stola")).toHaveValue("21");
  await tableDialog.getByLabel("Broj mjesta").fill("4");
  await tableDialog.getByRole("button", { name: "Sačuvaj" }).click();
  await expect(tableDialog).toBeHidden();

  const card = manager.getByRole("listitem").filter({ hasText: "Sto 21" });
  const qrImage = card.getByRole("img", { name: "QR kod za sto 21" });
  await expect(qrImage).toBeVisible();
  await expect.poll(() => qrImage.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);

  const [table] = await sql<{ id: string }>(
    `SELECT t.id FROM "Table" t JOIN "Restaurant" r ON r.id = t."restaurantId" WHERE r.slug = 'cafe-central' AND t.number = 21`,
  );
  const png = await manager.request.get(`/api/manager/tables/${table!.id}/qr?format=png&download=1`);
  expect(png.status()).toBe(200);
  expect(png.headers()["content-type"]).toContain("image/png");
  expect((await png.body()).subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");

  // A guest at the new table can order the new product.
  const guestCtx = await phone(browser);
  const guest = await guestCtx.newPage();
  await scan(guest, "cafe-central", 21);
  await expect(guest.getByText(product).first()).toBeVisible();
  await expect(guest.getByText("4,20 KM").first()).toBeVisible();
  await addToCart(guest, product);
  await submitCart(guest);
  await expect(guest.getByText("Narudžba poslana").first()).toBeVisible();

  // Rotating the code: the old one stops working immediately.
  const oldToken = await qrToken("cafe-central", 21);
  await card.getByRole("button", { name: "Radnje za sto 21" }).click();
  await manager.getByRole("menuitem", { name: "Novi QR kod" }).click();
  await manager.getByRole("button", { name: "Generiši novi kod" }).click();
  await expect.poll(() => qrToken("cafe-central", 21)).not.toBe(oldToken);

  const strangerCtx = await phone(browser);
  const stranger = await strangerCtx.newPage();
  await stranger.goto(`/r/cafe-central/table/${oldToken}`);
  await expect(stranger).toHaveURL(/notice=invalid/);
  await expect(stranger.getByText("QR kod nije važeći")).toBeVisible();
  const joined = await sql<{ n: string }>(
    `SELECT count(*) AS n FROM "CustomerSession" cs JOIN "TableSession" s ON s.id = cs."tableSessionId"
       WHERE s."tableId" = $1`,
    [table!.id],
  );
  expect(Number(joined[0]!.n)).toBe(1); // only the real guest, not the stale code

  await strangerCtx.close();
  await guestCtx.close();
  await manager.context().close();
});
