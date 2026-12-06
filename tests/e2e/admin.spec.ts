import { expect, test } from "@playwright/test";
import { sql, staffPage } from "./helpers";

test("Super admin registers a restaurant, its manager can log in, modules toggle and planned ones stay locked", async ({
  browser,
}) => {
  const stamp = Date.now().toString(36);
  const name = `Pekara Test ${stamp}`;
  const managerEmail = `menadzer-${stamp}@pekara.test`;
  const managerPassword = "PekaraTest123!";

  const admin = await staffPage(browser, "admin@smartorder.test");
  await expect(admin).toHaveURL(/\/admin/);

  // Register a new restaurant with the kitchen screen on and the bar off.
  await admin.goto("/admin/restaurants");
  await admin.getByRole("button", { name: "Novi objekat" }).click();
  const dialog = admin.getByRole("dialog", { name: "Novi objekat" });
  await dialog.getByLabel("Naziv").fill(name);
  await expect(dialog.getByLabel("Adresa menija (slug)")).toHaveValue(`pekara-test-${stamp}`);
  await dialog.getByLabel("Grad").fill("Mostar");
  await dialog.getByRole("switch", { name: /Kuhinjski ekran/ }).click();
  await dialog.getByLabel("Ime i prezime").fill("Amra Test");
  await dialog.getByLabel("Email za prijavu").fill(managerEmail);
  await dialog.getByLabel("Privremena lozinka").fill(managerPassword);
  await dialog.getByRole("button", { name: "Registruj objekat" }).click();

  await expect(admin).toHaveURL(/\/admin\/restaurants\/[0-9a-f-]{36}$/);
  await expect(admin.getByRole("heading", { name, level: 1 })).toBeVisible();

  const [row] = await sql<{ id: string; status: string }>(`SELECT id, status FROM "Restaurant" WHERE name = $1`, [
    name,
  ]);
  expect(row?.status).toBe("ACTIVE");
  const modules = await sql<{ module: string; enabled: boolean }>(
    `SELECT module::text, enabled FROM "RestaurantModule" WHERE "restaurantId" = $1`,
    [row!.id],
  );
  const enabled = (m: string) => modules.find((x) => x.module === m)?.enabled ?? false;
  expect(enabled("CORE_ORDERING")).toBe(true);
  expect(enabled("KITCHEN_DISPLAY")).toBe(true);
  expect(enabled("BAR_DISPLAY")).toBe(false);

  const moduleState = async (m: string) => {
    const [r] = await sql<{ enabled: boolean }>(
      `SELECT enabled FROM "RestaurantModule" WHERE "restaurantId" = $1 AND module = $2::"ModuleType"`,
      [row!.id, m],
    );
    return r?.enabled;
  };

  // Modules tab: switch the bar screen on and the kitchen screen off.
  await admin.getByRole("tab", { name: "Moduli" }).click();
  const bar = admin.getByRole("switch", { name: "Ekran za šank" });
  await expect(bar).not.toBeChecked();
  await bar.click();
  await expect(bar).toBeChecked();
  await expect.poll(() => moduleState("BAR_DISPLAY")).toBe(true);

  const kitchen = admin.getByRole("switch", { name: "Kuhinjski ekran" });
  await expect(kitchen).toBeChecked();
  await kitchen.click();
  await expect(kitchen).not.toBeChecked();
  await expect.poll(() => moduleState("KITCHEN_DISPLAY")).toBe(false);

  // Planned modules are listed without a switch, and the API refuses to enable them.
  await expect(admin.getByText("Rezervacije", { exact: true })).toBeVisible();
  await expect(admin.getByRole("switch", { name: "Rezervacije" })).toHaveCount(0);
  const refused = await admin.request.post(`/api/admin/restaurants/${row!.id}/modules`, {
    data: { module: "RESERVATIONS", enabled: true },
  });
  expect(refused.ok()).toBe(false);

  // The change is in the activity log.
  await admin.getByRole("tab", { name: "Aktivnost" }).click();
  await expect(admin.getByText("Modul uključen").first()).toBeVisible();
  await expect(admin.getByText("Modul isključen").first()).toBeVisible();

  // The new manager logs in with the temporary password and lands on their restaurant.
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: "bs-BA" });
  const manager = await ctx.newPage();
  await manager.goto("/login");
  await manager.getByLabel("Email").fill(managerEmail);
  await manager.getByLabel("Lozinka").fill(managerPassword);
  await manager.getByRole("button", { name: "Prijavi se" }).click();
  await expect(manager).toHaveURL(/\/manager/);
  await expect(manager.getByText(name).first()).toBeVisible();

  await ctx.close();
  await admin.context().close();
});
