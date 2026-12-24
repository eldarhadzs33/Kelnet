import "server-only";
import { db } from "@/server/db";
import { AppError, conflict, isForeignKeyViolation, notFound } from "@/lib/errors";
import { audit } from "@/server/audit";
import type { StaffContext } from "@/server/authorization/context";
import type { CategoryInput, ProductInput } from "@/features/menu/schemas";
import { slugify } from "./tenant";

// ─── Public menu ────────────────────────────────────────────────────────────

export async function getPublicRestaurant(slug: string) {
  const restaurant = await db.restaurant.findUnique({
    where: { slug },
    include: { settings: true, modules: { where: { enabled: true }, select: { module: true } } },
  });
  if (!restaurant || !restaurant.settings) return null;
  const s = restaurant.settings;
  return {
    id: restaurant.id,
    name: restaurant.name,
    slug: restaurant.slug,
    businessType: restaurant.businessType,
    city: restaurant.city,
    active: restaurant.status === "ACTIVE",
    orderingEnabled:
      restaurant.status === "ACTIVE" &&
      s.orderingEnabled &&
      restaurant.modules.some((m) => m.module === "CORE_ORDERING"),
    description: s.description,
    logoUrl: s.logoUrl,
    primaryColor: s.primaryColor,
    accentColor: s.accentColor,
    address: s.address,
    phone: s.phone,
    openingHours: s.openingHours,
    currencyLabel: s.currencyLabel,
    maxItemQuantity: s.maxItemQuantity,
  };
}
export type PublicRestaurant = NonNullable<Awaited<ReturnType<typeof getPublicRestaurant>>>;

/** Customer-facing menu: active categories with non-archived products (unavailable ones flagged). */
export async function getPublicMenu(slug: string) {
  const restaurant = await getPublicRestaurant(slug);
  if (!restaurant || !restaurant.active) throw notFound("Objekat");
  const categories = await db.category.findMany({
    where: { restaurantId: restaurant.id, active: true, archivedAt: null },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: {
      products: {
        where: { archivedAt: null },
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
        select: {
          id: true,
          name: true,
          description: true,
          priceMinor: true,
          imageUrl: true,
          available: true,
          popular: true,
        },
      },
    },
  });
  return {
    restaurant,
    categories: categories
      .filter((c) => c.products.length > 0)
      .map((c) => ({ id: c.id, name: c.name, slug: c.slug, description: c.description, products: c.products })),
  };
}
export type PublicMenu = Awaited<ReturnType<typeof getPublicMenu>>;

// ─── Manager: categories ────────────────────────────────────────────────────

export async function listMenuForManager(ctx: StaffContext) {
  const [categories, archivedCategories] = await Promise.all([
    db.category.findMany({
      where: { restaurantId: ctx.restaurantId, archivedAt: null },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      include: {
        products: { orderBy: [{ archivedAt: "asc" }, { sortOrder: "asc" }, { name: "asc" }] },
      },
    }),
    // Archived categories, newest first, so a manager can bring one back or delete it for good.
    db.category.findMany({
      where: { restaurantId: ctx.restaurantId, archivedAt: { not: null } },
      orderBy: { archivedAt: "desc" },
      include: { _count: { select: { products: true } } },
    }),
  ]);
  return { categories, archivedCategories };
}

async function uniqueSlug(base: string, exists: (slug: string) => Promise<boolean>): Promise<string> {
  const root = slugify(base) || "stavka";
  let slug = root;
  for (let i = 2; await exists(slug); i++) slug = `${root}-${i}`;
  return slug;
}

export async function createCategory(ctx: StaffContext, input: CategoryInput) {
  const slug = await uniqueSlug(input.name, async (s) =>
    Boolean(
      await db.category.findUnique({ where: { restaurantId_slug: { restaurantId: ctx.restaurantId, slug: s } } }),
    ),
  );
  const max = await db.category.aggregate({ where: { restaurantId: ctx.restaurantId }, _max: { sortOrder: true } });
  return db.category.create({
    data: {
      restaurantId: ctx.restaurantId,
      name: input.name,
      slug,
      description: input.description || null,
      active: input.active,
      sortOrder: (max._max.sortOrder ?? 0) + 1,
    },
  });
}

export async function updateCategory(ctx: StaffContext, id: string, input: CategoryInput) {
  const category = await db.category.findFirst({ where: { id, restaurantId: ctx.restaurantId } });
  if (!category) throw notFound("Kategorija");
  return db.category.update({
    where: { id },
    data: { name: input.name, description: input.description || null, active: input.active },
  });
}

/** Archive a category. Its products disappear from the menu but stay in order history. */
export async function archiveCategory(ctx: StaffContext, id: string) {
  const category = await db.category.findFirst({ where: { id, restaurantId: ctx.restaurantId } });
  if (!category) throw notFound("Kategorija");
  const now = new Date();
  await db.$transaction([
    db.category.update({ where: { id }, data: { archivedAt: now, active: false } }),
    db.product.updateMany({
      where: { categoryId: id, restaurantId: ctx.restaurantId, archivedAt: null },
      data: { archivedAt: now },
    }),
  ]);
  await audit({
    restaurantId: ctx.restaurantId,
    actorUserId: ctx.userId,
    action: "category.archive",
    entityType: "Category",
    entityId: id,
    metadata: { name: category.name },
  });
  return { id };
}

export async function reorderCategories(ctx: StaffContext, ids: string[]) {
  const owned = await db.category.findMany({
    where: { restaurantId: ctx.restaurantId, id: { in: ids } },
    select: { id: true },
  });
  if (owned.length !== new Set(ids).size) throw new AppError("NOT_FOUND", "Kategorija nije pronađena.");
  await db.$transaction(ids.map((id, index) => db.category.update({ where: { id }, data: { sortOrder: index + 1 } })));
  return { ok: true };
}

// ─── Manager: products ──────────────────────────────────────────────────────

async function assertCategory(ctx: StaffContext, categoryId: string) {
  const category = await db.category.findFirst({
    where: { id: categoryId, restaurantId: ctx.restaurantId, archivedAt: null },
  });
  if (!category) throw new AppError("VALIDATION", "Odabrana kategorija ne postoji.");
}

export async function createProduct(ctx: StaffContext, input: ProductInput) {
  await assertCategory(ctx, input.categoryId);
  const slug = await uniqueSlug(input.name, async (s) =>
    Boolean(await db.product.findUnique({ where: { restaurantId_slug: { restaurantId: ctx.restaurantId, slug: s } } })),
  );
  const max = await db.product.aggregate({
    where: { restaurantId: ctx.restaurantId, categoryId: input.categoryId },
    _max: { sortOrder: true },
  });
  const product = await db.product.create({
    data: {
      restaurantId: ctx.restaurantId,
      categoryId: input.categoryId,
      name: input.name,
      slug,
      description: input.description || null,
      priceMinor: input.priceMinor,
      station: input.station,
      available: input.available,
      popular: input.popular,
      imageUrl: input.imageUrl || null,
      sortOrder: (max._max.sortOrder ?? 0) + 1,
    },
  });
  await audit({
    restaurantId: ctx.restaurantId,
    actorUserId: ctx.userId,
    action: "product.create",
    entityType: "Product",
    entityId: product.id,
    metadata: { name: product.name, priceMinor: product.priceMinor },
  });
  return product;
}

/**
 * Update a product. Price changes only affect future orders – order items keep their own
 * price snapshot.
 */
export async function updateProduct(ctx: StaffContext, id: string, input: ProductInput) {
  const product = await db.product.findFirst({ where: { id, restaurantId: ctx.restaurantId } });
  if (!product) throw notFound("Proizvod");
  await assertCategory(ctx, input.categoryId);
  const updated = await db.product.update({
    where: { id },
    data: {
      categoryId: input.categoryId,
      name: input.name,
      description: input.description || null,
      priceMinor: input.priceMinor,
      station: input.station,
      available: input.available,
      popular: input.popular,
      imageUrl: input.imageUrl || null,
    },
  });
  if (product.priceMinor !== updated.priceMinor) {
    await audit({
      restaurantId: ctx.restaurantId,
      actorUserId: ctx.userId,
      action: "product.price_change",
      entityType: "Product",
      entityId: id,
      metadata: { name: updated.name, from: product.priceMinor, to: updated.priceMinor },
    });
  }
  return updated;
}

export async function setProductArchived(ctx: StaffContext, id: string, archived: boolean) {
  const product = await db.product.findFirst({ where: { id, restaurantId: ctx.restaurantId } });
  if (!product) throw notFound("Proizvod");
  const updated = await db.product.update({ where: { id }, data: { archivedAt: archived ? new Date() : null } });
  await audit({
    restaurantId: ctx.restaurantId,
    actorUserId: ctx.userId,
    action: archived ? "product.archive" : "product.restore",
    entityType: "Product",
    entityId: id,
    metadata: { name: product.name },
  });
  return updated;
}

const HAS_HISTORY = "ima historiju narudžbi i ne može se trajno obrisati. Arhivirajte ga umjesto toga.";

/**
 * Permanently delete a product. Only possible while it has never been ordered: order history
 * and revenue reports reference products, so those must be archived instead.
 */
export async function deleteProduct(ctx: StaffContext, id: string) {
  const product = await db.product.findFirst({ where: { id, restaurantId: ctx.restaurantId } });
  if (!product) throw notFound("Proizvod");
  const ordered = await db.orderItem.count({ where: { productId: id, restaurantId: ctx.restaurantId } });
  if (ordered > 0) throw conflict(`Proizvod „${product.name}“ ${HAS_HISTORY}`);
  try {
    await db.product.delete({ where: { id } });
  } catch (error) {
    // An order was placed between the check and the delete.
    if (isForeignKeyViolation(error)) throw conflict(`Proizvod „${product.name}“ ${HAS_HISTORY}`);
    throw error;
  }
  await audit({
    restaurantId: ctx.restaurantId,
    actorUserId: ctx.userId,
    action: "product.delete",
    entityType: "Product",
    entityId: id,
    metadata: { name: product.name },
  });
  return { id };
}

/**
 * Permanently delete a category together with its products. Refused if any of its products
 * was ever ordered (archive the category instead).
 */
export async function deleteCategory(ctx: StaffContext, id: string) {
  const category = await db.category.findFirst({ where: { id, restaurantId: ctx.restaurantId } });
  if (!category) throw notFound("Kategorija");
  const ordered = await db.orderItem.count({
    where: { restaurantId: ctx.restaurantId, product: { categoryId: id } },
  });
  if (ordered > 0) {
    throw conflict(
      `Kategorija „${category.name}“ sadrži proizvode koji imaju historiju narudžbi. Arhivirajte je umjesto toga.`,
    );
  }
  try {
    await db.$transaction([
      db.product.deleteMany({ where: { categoryId: id, restaurantId: ctx.restaurantId } }),
      db.category.delete({ where: { id } }),
    ]);
  } catch (error) {
    if (isForeignKeyViolation(error)) {
      throw conflict(
        `Kategorija „${category.name}“ sadrži proizvode koji imaju historiju narudžbi. Arhivirajte je umjesto toga.`,
      );
    }
    throw error;
  }
  await audit({
    restaurantId: ctx.restaurantId,
    actorUserId: ctx.userId,
    action: "category.delete",
    entityType: "Category",
    entityId: id,
    metadata: { name: category.name },
  });
  return { id };
}

/**
 * Bring an archived category back. Products archived together with it return too; products
 * that were archived on their own earlier stay archived.
 */
export async function restoreCategory(ctx: StaffContext, id: string) {
  const category = await db.category.findFirst({ where: { id, restaurantId: ctx.restaurantId } });
  if (!category) throw notFound("Kategorija");
  if (!category.archivedAt) throw conflict(`Kategorija „${category.name}“ nije arhivirana.`);
  const [, restored] = await db.$transaction([
    db.category.update({ where: { id }, data: { archivedAt: null, active: true } }),
    // archiveCategory stamps the category and its products with the same instant.
    db.product.updateMany({
      where: { categoryId: id, restaurantId: ctx.restaurantId, archivedAt: category.archivedAt },
      data: { archivedAt: null },
    }),
  ]);
  await audit({
    restaurantId: ctx.restaurantId,
    actorUserId: ctx.userId,
    action: "category.restore",
    entityType: "Category",
    entityId: id,
    metadata: { name: category.name, products: restored.count },
  });
  return { id, products: restored.count };
}
