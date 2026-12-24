import { describe, expect, it } from "vitest";
import { db } from "@/server/db";
import {
  archiveCategory,
  createCategory,
  createProduct,
  deleteCategory,
  deleteProduct,
  listMenuForManager,
  restoreCategory,
  setProductArchived,
} from "@/server/services/menu.service";
import { createTable, deleteTable } from "@/server/services/table.service";
import { createStaff, deleteStaff } from "@/server/services/staff.service";
import { codeOf, product, staff, table } from "./helpers";

const uniq = () => Math.random().toString(36).slice(2, 8);

describe("permanent delete (manager)", () => {
  describe("menu", () => {
    it("deletes a product that was never ordered", async () => {
      const m = await staff("manager@central.test");
      const cat = await createCategory(m, { name: `Test ${uniq()}`, active: true });
      const p = await createProduct(m, {
        categoryId: cat.id,
        name: `Novo ${uniq()}`,
        priceMinor: 300,
        station: "BAR",
        available: true,
        popular: false,
      });

      await deleteProduct(m, p.id);

      expect(await db.product.findUnique({ where: { id: p.id } })).toBeNull();
      expect(await db.auditLog.count({ where: { action: "product.delete", entityId: p.id } })).toBe(1);
      await deleteCategory(m, cat.id);
    });

    it("refuses to delete a product with order history and keeps it", async () => {
      const m = await staff("manager@central.test");
      const ordered = await db.product.findFirstOrThrow({
        where: { restaurantId: m.restaurantId, orderItems: { some: {} } },
      });
      expect(await codeOf(deleteProduct(m, ordered.id))).toBe("CONFLICT");
      expect(await db.product.findUnique({ where: { id: ordered.id } })).not.toBeNull();
    });

    it("deletes an empty category together with its unordered products", async () => {
      const m = await staff("manager@central.test");
      const cat = await createCategory(m, { name: `Prazna ${uniq()}`, active: true });
      const p = await createProduct(m, {
        categoryId: cat.id,
        name: `Jelo ${uniq()}`,
        priceMinor: 500,
        station: "KITCHEN",
        available: true,
        popular: false,
      });

      await deleteCategory(m, cat.id);

      expect(await db.category.findUnique({ where: { id: cat.id } })).toBeNull();
      expect(await db.product.findUnique({ where: { id: p.id } })).toBeNull();
    });

    it("refuses to delete a category whose products were ordered, and deletes nothing", async () => {
      const m = await staff("manager@central.test");
      const ordered = await db.product.findFirstOrThrow({
        where: { restaurantId: m.restaurantId, orderItems: { some: {} } },
      });
      const before = await db.product.count({ where: { categoryId: ordered.categoryId } });
      expect(await codeOf(deleteCategory(m, ordered.categoryId))).toBe("CONFLICT");
      expect(await db.category.findUnique({ where: { id: ordered.categoryId } })).not.toBeNull();
      expect(await db.product.count({ where: { categoryId: ordered.categoryId } })).toBe(before);
    });

    it("cannot delete another restaurant's product or category", async () => {
      const urban = await staff("manager@urban.test");
      const central = await product("cafe-central", "espresso");
      expect(await codeOf(deleteProduct(urban, central.id))).toBe("NOT_FOUND");
      expect(await codeOf(deleteCategory(urban, central.categoryId))).toBe("NOT_FOUND");
    });
  });

  describe("tables", () => {
    it("deletes a table that was never used", async () => {
      const m = await staff("manager@central.test");
      const t = await createTable(m, {
        number: 900 + Math.floor(Math.random() * 90),
        name: "Test sto",
        capacity: 2,
        active: true,
      });
      await deleteTable(m, t.id);
      expect(await db.table.findUnique({ where: { id: t.id } })).toBeNull();
      expect(await db.auditLog.count({ where: { action: "table.delete", entityId: t.id } })).toBe(1);
    });

    it("refuses to delete a table with visit history", async () => {
      const m = await staff("manager@central.test");
      const used = await db.table.findFirstOrThrow({
        where: { restaurantId: m.restaurantId, sessions: { some: {} } },
      });
      expect(await codeOf(deleteTable(m, used.id))).toBe("CONFLICT");
      expect(await db.table.findUnique({ where: { id: used.id } })).not.toBeNull();
    });

    it("cannot delete another restaurant's table", async () => {
      const urban = await staff("manager@urban.test");
      const t = await table("cafe-central", 1);
      expect(await codeOf(deleteTable(urban, t.id))).toBe("NOT_FOUND");
    });
  });

  describe("staff", () => {
    const newStaff = async (email: string) => {
      const m = await staff("manager@central.test");
      await createStaff(m, { name: "Za brisanje", email, phone: null, role: "WAITER", password: "SmartOrder123!" });
      return db.restaurantMembership.findFirstOrThrow({ where: { user: { email } } });
    };

    it("deletes the membership and the account, freeing the email", async () => {
      const email = `brisanje-${uniq()}@central.test`;
      const membership = await newStaff(email);
      const m = await staff("manager@central.test");

      await deleteStaff(m, membership.id);

      expect(await db.user.findUnique({ where: { email } })).toBeNull();
      expect(await db.restaurantMembership.findUnique({ where: { id: membership.id } })).toBeNull();
      // The email can be used again.
      await createStaff(m, { name: "Ponovo", email, phone: null, role: "WAITER", password: "SmartOrder123!" });
      await deleteStaff(m, (await db.restaurantMembership.findFirstOrThrow({ where: { user: { email } } })).id);
    });

    it("keeps the audit trail but detaches the deleted user from it", async () => {
      const email = `audit-${uniq()}@central.test`;
      const membership = await newStaff(email);
      const m = await staff("manager@central.test");
      await deleteStaff(m, membership.id);
      const entry = await db.auditLog.findFirstOrThrow({
        where: { action: "staff.delete", entityId: membership.userId },
      });
      expect(entry.actorUserId).toBe(m.userId);
    });

    it("does not let a manager delete their own account", async () => {
      const m = await staff("manager@central.test");
      const own = await db.restaurantMembership.findFirstOrThrow({
        where: { userId: m.userId, restaurantId: m.restaurantId },
      });
      expect(await codeOf(deleteStaff(m, own.id))).toBe("FORBIDDEN");
      expect(await db.user.findUnique({ where: { id: m.userId } })).not.toBeNull();
    });

    it("cannot delete staff of another restaurant", async () => {
      const urban = await staff("manager@urban.test");
      const waiter = await db.restaurantMembership.findFirstOrThrow({
        where: { user: { email: "waiter@central.test" } },
      });
      expect(await codeOf(deleteStaff(urban, waiter.id))).toBe("NOT_FOUND");
      expect(await db.user.findUnique({ where: { email: "waiter@central.test" } })).not.toBeNull();
    });
  });

  describe("archived categories", () => {
    const newProduct = (m: Awaited<ReturnType<typeof staff>>, categoryId: string) =>
      createProduct(m, {
        categoryId,
        name: `Proizvod ${uniq()}`,
        priceMinor: 400,
        station: "BAR",
        available: true,
        popular: false,
      });

    it("lists an archived category and restores it with the products archived with it", async () => {
      const m = await staff("manager@central.test");
      const cat = await createCategory(m, { name: `Arhiva ${uniq()}`, active: true });
      const withCategory = await newProduct(m, cat.id);
      const alone = await newProduct(m, cat.id);
      await setProductArchived(m, alone.id, true); // archived on its own, earlier

      await archiveCategory(m, cat.id);
      let menu = await listMenuForManager(m);
      expect(menu.categories.some((c) => c.id === cat.id)).toBe(false);
      const listed = menu.archivedCategories.find((c) => c.id === cat.id);
      expect(listed?._count.products).toBe(2);

      const result = await restoreCategory(m, cat.id);
      expect(result.products).toBe(1);
      menu = await listMenuForManager(m);
      expect(menu.archivedCategories.some((c) => c.id === cat.id)).toBe(false);
      const back = menu.categories.find((c) => c.id === cat.id);
      expect(back?.active).toBe(true);
      expect(back?.products.find((p) => p.id === withCategory.id)?.archivedAt).toBeNull();
      expect(back?.products.find((p) => p.id === alone.id)?.archivedAt).not.toBeNull();
      expect(await db.auditLog.count({ where: { action: "category.restore", entityId: cat.id } })).toBe(1);

      await deleteCategory(m, cat.id);
    });

    it("can delete an archived category for good", async () => {
      const m = await staff("manager@central.test");
      const cat = await createCategory(m, { name: `Brisanje ${uniq()}`, active: true });
      await newProduct(m, cat.id);
      await archiveCategory(m, cat.id);
      await deleteCategory(m, cat.id);
      expect(await db.category.findUnique({ where: { id: cat.id } })).toBeNull();
    });

    it("refuses to restore a category that is not archived, or another restaurant's", async () => {
      const m = await staff("manager@central.test");
      const urban = await staff("manager@urban.test");
      const cat = await createCategory(m, { name: `Aktivna ${uniq()}`, active: true });
      expect(await codeOf(restoreCategory(m, cat.id))).toBe("CONFLICT");
      await archiveCategory(m, cat.id);
      expect(await codeOf(restoreCategory(urban, cat.id))).toBe("NOT_FOUND");
      expect((await listMenuForManager(urban)).archivedCategories.some((c) => c.id === cat.id)).toBe(false);
      await deleteCategory(m, cat.id);
    });
  });
});
