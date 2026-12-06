import "server-only";
import type { ModuleType } from "@/generated/prisma/enums";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/server/db";
import { AppError, isUniqueViolation, notFound } from "@/lib/errors";
import { audit } from "@/server/audit";
import { hashPassword } from "@/server/auth/password";
import type { AdminContext, StaffContext } from "@/server/authorization/context";
import { assertModuleToggleAllowed, IMPLEMENTED_MODULES, PLANNED_MODULES } from "@/features/auth/permissions";
import type {
  CreateRestaurantInput,
  RestaurantSettingsInput,
  SubscriptionInput,
  UpdateRestaurantInput,
} from "@/features/restaurants/schemas";
import { platformSettingsSchema } from "@/features/restaurants/schemas";
import type { z } from "zod";
import { DEFAULT_OPENING_HOURS } from "@/features/restaurants/defaults";

const ALL_MODULES: ModuleType[] = [...IMPLEMENTED_MODULES, ...PLANNED_MODULES];

// ─── Manager: own restaurant settings ───────────────────────────────────────

export async function getRestaurantSettings(ctx: StaffContext) {
  const [restaurant, platform] = await Promise.all([
    db.restaurant.findUniqueOrThrow({
      where: { id: ctx.restaurantId },
      include: { settings: true, modules: true, subscription: true },
    }),
    db.platformSettings.findUnique({ where: { id: 1 }, select: { platformName: true, supportEmail: true } }),
  ]);
  return {
    id: restaurant.id,
    name: restaurant.name,
    slug: restaurant.slug,
    settings: restaurant.settings!,
    modules: ALL_MODULES.map((m) => ({
      module: m,
      enabled: restaurant.modules.some((x) => x.module === m && x.enabled),
      implemented: IMPLEMENTED_MODULES.includes(m),
    })),
    subscription: restaurant.subscription,
    support: { platformName: platform?.platformName ?? "SmartOrder", email: platform?.supportEmail ?? null },
  };
}

/** Managers may edit their restaurant's settings – but never modules or subscriptions. */
export async function updateRestaurantSettings(ctx: StaffContext, input: RestaurantSettingsInput) {
  const { name, email, ...settings } = input;
  await db.$transaction([
    db.restaurant.update({ where: { id: ctx.restaurantId }, data: { name } }),
    db.restaurantSettings.update({
      where: { restaurantId: ctx.restaurantId },
      data: { ...settings, email: email || null, openingHours: settings.openingHours },
    }),
  ]);
  await audit({
    restaurantId: ctx.restaurantId,
    actorUserId: ctx.userId,
    action: "settings.update",
    entityType: "RestaurantSettings",
    entityId: ctx.restaurantId,
    metadata: {
      orderingEnabled: input.orderingEnabled,
      requireWaiterOpen: input.requireWaiterOpen,
      requireTablePin: input.requireTablePin,
    },
  });
  return { ok: true };
}

// ─── Super admin ────────────────────────────────────────────────────────────

export async function getAdminOverview() {
  const [total, active, completedOrders, subscriptions, recent] = await Promise.all([
    db.restaurant.count(),
    db.restaurant.count({ where: { status: "ACTIVE" } }),
    db.order.count({ where: { status: "DELIVERED" } }),
    db.subscription.findMany({
      select: {
        status: true,
        monthlyPriceMinor: true,
        expiresAt: true,
        restaurant: { select: { id: true, name: true } },
      },
      orderBy: { expiresAt: "asc" },
    }),
    db.restaurant.findMany({
      orderBy: { createdAt: "desc" },
      take: 6,
      include: { subscription: true, settings: { select: { primaryColor: true, logoUrl: true } } },
    }),
  ]);
  const now = new Date();
  const activeSubs = subscriptions.filter((s) => (s.status === "ACTIVE" || s.status === "TRIAL") && s.expiresAt > now);
  return {
    totalRestaurants: total,
    activeRestaurants: active,
    inactiveRestaurants: total - active,
    completedOrders,
    activeSubscriptions: activeSubs.length,
    // Estimated MRR counts paying (ACTIVE) subscriptions only – trials are excluded.
    mrrMinor: activeSubs.filter((s) => s.status === "ACTIVE").reduce((sum, s) => sum + s.monthlyPriceMinor, 0),
    // Needs attention: overdue, or expiring within 14 days.
    attention: subscriptions
      .filter(
        (s) =>
          s.status === "PAST_DUE" ||
          s.status === "EXPIRED" ||
          ((s.status === "ACTIVE" || s.status === "TRIAL") && s.expiresAt.getTime() - now.getTime() < 14 * 86_400_000),
      )
      .map((s) => ({
        restaurantId: s.restaurant.id,
        name: s.restaurant.name,
        status: s.status,
        expiresAt: s.expiresAt,
        monthlyPriceMinor: s.monthlyPriceMinor,
      })),
    recent: recent.map((r) => ({
      id: r.id,
      name: r.name,
      slug: r.slug,
      city: r.city,
      status: r.status,
      createdAt: r.createdAt,
      primaryColor: r.settings?.primaryColor ?? "#059669",
      logoUrl: r.settings?.logoUrl ?? null,
      subscriptionStatus: r.subscription?.status ?? null,
    })),
  };
}

export async function listRestaurants() {
  const since = new Date(Date.now() - 30 * 24 * 60 * 60_000);
  const restaurants = await db.restaurant.findMany({
    orderBy: { createdAt: "asc" },
    include: {
      settings: { select: { primaryColor: true, logoUrl: true } },
      subscription: true,
      modules: { where: { enabled: true }, select: { module: true } },
      _count: { select: { tables: true, memberships: true } },
    },
  });
  const orderCounts = await db.order.groupBy({
    by: ["restaurantId"],
    where: { status: "DELIVERED", createdAt: { gte: since } },
    _count: { _all: true },
  });
  return restaurants.map((r) => ({
    id: r.id,
    name: r.name,
    slug: r.slug,
    city: r.city,
    businessType: r.businessType,
    status: r.status,
    createdAt: r.createdAt,
    primaryColor: r.settings?.primaryColor ?? "#059669",
    logoUrl: r.settings?.logoUrl ?? null,
    tables: r._count.tables,
    staff: r._count.memberships,
    orders30d: orderCounts.find((o) => o.restaurantId === r.id)?._count._all ?? 0,
    modules: r.modules.map((m) => m.module),
    subscription: r.subscription,
  }));
}

/**
 * Register a new restaurant with settings, modules, subscription and its first manager account –
 * all in one transaction.
 */
export async function createRestaurant(admin: AdminContext, input: CreateRestaurantInput) {
  const passwordHash = await hashPassword(input.manager.password);
  const now = new Date();
  const trialEnds = new Date(now.getTime() + input.trialDays * 24 * 60 * 60_000);
  try {
    return await db.$transaction(async (tx) => {
      const restaurant = await tx.restaurant.create({
        data: {
          name: input.name,
          slug: input.slug,
          businessType: input.businessType,
          city: input.city,
          status: "ACTIVE",
          settings: {
            create: { primaryColor: input.primaryColor, openingHours: DEFAULT_OPENING_HOURS },
          },
          modules: {
            create: ALL_MODULES.map((module) => ({
              module,
              enabled:
                module === "CORE_ORDERING" ||
                (module === "KITCHEN_DISPLAY" && input.kitchenEnabled) ||
                (module === "BAR_DISPLAY" && input.barEnabled),
            })),
          },
          subscription: {
            create: {
              monthlyPriceMinor: input.monthlyPriceMinor,
              status: input.trialDays > 0 ? "TRIAL" : "ACTIVE",
              startDate: now,
              trialEndsAt: input.trialDays > 0 ? trialEnds : null,
              expiresAt: input.trialDays > 0 ? trialEnds : new Date(now.getTime() + 30 * 24 * 60 * 60_000),
            },
          },
        },
      });
      const manager = await tx.user.create({
        data: { name: input.manager.name, email: input.manager.email, passwordHash },
      });
      await tx.restaurantMembership.create({
        data: { userId: manager.id, restaurantId: restaurant.id, role: "MANAGER" },
      });
      await audit(
        {
          restaurantId: restaurant.id,
          actorUserId: admin.userId,
          action: "restaurant.create",
          entityType: "Restaurant",
          entityId: restaurant.id,
          metadata: { name: restaurant.name, slug: restaurant.slug, manager: manager.email },
        },
        tx,
      );
      return { id: restaurant.id, slug: restaurant.slug };
    });
  } catch (error) {
    if (isUniqueViolation(error, "slug")) throw new AppError("CONFLICT", "Slug je već zauzet.");
    if (isUniqueViolation(error, "email")) throw new AppError("CONFLICT", "Email menadžera je već registrovan.");
    if (isUniqueViolation(error)) throw new AppError("CONFLICT", "Slug ili email već postoji.");
    throw error;
  }
}

export async function getRestaurantForAdmin(id: string) {
  const restaurant = await db.restaurant.findUnique({
    where: { id },
    include: {
      settings: true,
      subscription: true,
      modules: true,
      memberships: {
        where: { role: "MANAGER" },
        include: { user: { select: { name: true, email: true, active: true } } },
      },
      _count: { select: { tables: true, memberships: true, products: true } },
    },
  });
  if (!restaurant) throw notFound("Objekat");
  const since = new Date(Date.now() - 30 * 24 * 60 * 60_000);
  const [orders30d, revenue30d, openSessions, lastOrder, auditLogs] = await Promise.all([
    db.order.count({ where: { restaurantId: id, status: "DELIVERED", createdAt: { gte: since } } }),
    db.bill.aggregate({
      where: { restaurantId: id, status: "PAID", paidAt: { gte: since } },
      _sum: { totalMinor: true },
    }),
    db.tableSession.count({ where: { restaurantId: id, status: "OPEN" } }),
    db.order.findFirst({ where: { restaurantId: id }, orderBy: { createdAt: "desc" }, select: { createdAt: true } }),
    db.auditLog.findMany({
      where: { restaurantId: id },
      orderBy: { createdAt: "desc" },
      take: 25,
      include: { actor: { select: { name: true, email: true } } },
    }),
  ]);
  return {
    restaurant: {
      id: restaurant.id,
      name: restaurant.name,
      slug: restaurant.slug,
      businessType: restaurant.businessType,
      city: restaurant.city,
      status: restaurant.status,
      createdAt: restaurant.createdAt,
      settings: restaurant.settings,
      subscription: restaurant.subscription,
      managers: restaurant.memberships.map((m) => m.user),
      counts: restaurant._count,
    },
    modules: ALL_MODULES.map((m) => ({
      module: m,
      enabled: restaurant.modules.some((x) => x.module === m && x.enabled),
      implemented: IMPLEMENTED_MODULES.includes(m),
    })),
    activity: {
      orders30d,
      revenue30dMinor: revenue30d._sum.totalMinor ?? 0,
      openSessions,
      lastOrderAt: lastOrder?.createdAt ?? null,
    },
    auditLogs: auditLogs.map((a) => ({
      id: a.id,
      action: a.action,
      entityType: a.entityType,
      metadata: a.metadata,
      createdAt: a.createdAt,
      actor: a.actor?.name ?? a.actor?.email ?? "Sistem",
    })),
  };
}

export async function updateRestaurant(admin: AdminContext, id: string, input: UpdateRestaurantInput) {
  const existing = await db.restaurant.findUnique({ where: { id } });
  if (!existing) throw notFound("Objekat");
  try {
    await db.$transaction([
      db.restaurant.update({
        where: { id },
        data: {
          name: input.name,
          slug: input.slug,
          businessType: input.businessType,
          city: input.city,
          status: input.status,
        },
      }),
      db.restaurantSettings.update({
        where: { restaurantId: id },
        data: { primaryColor: input.primaryColor, accentColor: input.accentColor, logoUrl: input.logoUrl || null },
      }),
    ]);
  } catch (error) {
    if (isUniqueViolation(error)) throw new AppError("CONFLICT", "Slug je već zauzet.");
    throw error;
  }
  await audit({
    restaurantId: id,
    actorUserId: admin.userId,
    action: existing.status !== input.status ? `restaurant.${input.status.toLowerCase()}` : "restaurant.update",
    entityType: "Restaurant",
    entityId: id,
    metadata: { name: input.name, slug: input.slug, status: input.status },
  });
  return { ok: true };
}

/** Feature flags: only implemented modules can be activated. */
export async function setRestaurantModule(admin: AdminContext, id: string, module: ModuleType, enabled: boolean) {
  assertModuleToggleAllowed(module, enabled);
  const restaurant = await db.restaurant.findUnique({ where: { id } });
  if (!restaurant) throw notFound("Objekat");
  await db.restaurantModule.upsert({
    where: { restaurantId_module: { restaurantId: id, module } },
    create: { restaurantId: id, module, enabled },
    update: { enabled },
  });
  await audit({
    restaurantId: id,
    actorUserId: admin.userId,
    action: enabled ? "module.enable" : "module.disable",
    entityType: "RestaurantModule",
    entityId: id,
    metadata: { module },
  });
  return { module, enabled };
}

export async function updateSubscription(admin: AdminContext, restaurantId: string, input: SubscriptionInput) {
  const restaurant = await db.restaurant.findUnique({ where: { id: restaurantId } });
  if (!restaurant) throw notFound("Objekat");
  if (input.expiresAt <= input.startDate) {
    throw new AppError("VALIDATION", "Datum isteka mora biti nakon datuma početka.");
  }
  const data = {
    monthlyPriceMinor: input.monthlyPriceMinor,
    status: input.status,
    startDate: input.startDate,
    expiresAt: input.expiresAt,
    trialEndsAt: input.trialEndsAt ?? null,
    notes: input.notes,
  };
  await db.subscription.upsert({ where: { restaurantId }, create: { restaurantId, ...data }, update: data });
  await audit({
    restaurantId,
    actorUserId: admin.userId,
    action: "subscription.update",
    entityType: "Subscription",
    entityId: restaurantId,
    metadata: { status: input.status, monthlyPriceMinor: input.monthlyPriceMinor },
  });
  return { ok: true };
}

export async function listSubscriptions() {
  const subs = await db.subscription.findMany({
    orderBy: { expiresAt: "asc" },
    include: { restaurant: { select: { id: true, name: true, slug: true, status: true } } },
  });
  return subs;
}

export async function getPlatformSettings() {
  return db.platformSettings.upsert({ where: { id: 1 }, create: { id: 1 }, update: {} });
}

export async function updatePlatformSettings(admin: AdminContext, input: z.infer<typeof platformSettingsSchema>) {
  const data = { ...input, supportEmail: input.supportEmail || null };
  await db.platformSettings.upsert({ where: { id: 1 }, create: { id: 1, ...data }, update: data });
  await audit({
    actorUserId: admin.userId,
    action: "platform.settings_update",
    entityType: "PlatformSettings",
    entityId: "1",
    metadata: data as Prisma.InputJsonValue,
  });
  return { ok: true };
}
