import "dotenv/config";
import { randomUUID } from "node:crypto";
import { expect, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { devices } from "@playwright/test";
import { Client } from "pg";

export const PASSWORD = "SmartOrder123!";

/** Direct read access to the E2E database (look up secret QR tokens, verify side effects). */
export async function sql<T = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<T[]> {
  const client = new Client({ connectionString: process.env.E2E_DATABASE_URL });
  await client.connect();
  try {
    return (await client.query(text, params)).rows as T[];
  } finally {
    await client.end();
  }
}

export async function qrToken(restaurantSlug: string, tableNumber: number): Promise<string> {
  const [row] = await sql<{ qrToken: string }>(
    `SELECT t."qrToken" FROM "Table" t JOIN "Restaurant" r ON r.id = t."restaurantId" WHERE r.slug = $1 AND t.number = $2`,
    [restaurantSlug, tableNumber],
  );
  if (!row) throw new Error(`table ${restaurantSlug}#${tableNumber} not found`);
  return row.qrToken;
}

export async function productId(restaurantSlug: string, slug: string): Promise<string> {
  const [row] = await sql<{ id: string }>(
    `SELECT p.id FROM "Product" p JOIN "Restaurant" r ON r.id = p."restaurantId" WHERE r.slug = $1 AND p.slug = $2`,
    [restaurantSlug, slug],
  );
  return row!.id;
}

/** A guest's phone: mobile viewport, own cookie jar. */
export async function phone(browser: Browser): Promise<BrowserContext> {
  return browser.newContext({ ...devices["Pixel 7"], locale: "bs-BA", timezoneId: "Europe/Sarajevo" });
}

/** Staff device logged in through the real login form. */
export async function staffPage(browser: Browser, email: string): Promise<Page> {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: "bs-BA" });
  const page = await context.newPage();
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Lozinka").fill(PASSWORD);
  await page.getByRole("button", { name: "Prijavi se" }).click();
  await expect(page).not.toHaveURL(/\/login/);
  return page;
}

/** Guest scans a table QR code and lands on the menu. */
export async function scan(page: Page, restaurantSlug: string, tableNumber: number) {
  await page.goto(`/r/${restaurantSlug}/table/${await qrToken(restaurantSlug, tableNumber)}`);
  await expect(page).toHaveURL(new RegExp(`/r/${restaurantSlug}/menu`));
}

export async function addToCart(page: Page, productName: string, times = 1) {
  for (let i = 0; i < times; i++) {
    await page
      .getByRole("button", { name: `Dodaj ${productName} u korpu` })
      .first()
      .click();
  }
}

export async function submitCart(page: Page) {
  await page.getByRole("link", { name: /Pregledaj korpu/ }).click();
  await expect(page).toHaveURL(/\/cart/);
  await page.getByRole("button", { name: /Pošalji narudžbu/ }).click();
  await expect(page).toHaveURL(/\/order/);
}

export const uuid = () => randomUUID();
