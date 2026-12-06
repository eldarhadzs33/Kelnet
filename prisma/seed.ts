/**
 * SmartOrder database seed – safe to run repeatedly.
 *
 *   npm run db:seed                          # upsert demo data; generate activity only if none exists
 *   npm run db:seed:fresh                    # wipe & regenerate demo orders/visits/bills
 *   tsx prisma/seed.ts --no-activity         # catalog, accounts and tables only (test databases)
 *
 * ⚠ The demo accounts below are DEVELOPMENT-ONLY credentials. Never seed them in production.
 */
import "dotenv/config";
import { existsSync } from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { hash } from "@node-rs/argon2";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { PG_SESSION_OPTIONS } from "../src/server/pg-session";
import type { ModuleType, UserRole } from "../src/generated/prisma/enums";
import { CENTRAL_MENU, DEV_PASSWORD, URBAN_MENU, type SeedCategory } from "./seed/data";
import { resetActivity, seedActivity, type LiveVisit } from "./seed/activity";
import { ago, seedAuditTrail } from "./seed/audit";

if (process.env.NODE_ENV === "production" && process.env.ALLOW_DEMO_SEED !== "true") {
  console.error("Refusing to seed demo accounts in production. Set ALLOW_DEMO_SEED=true to override.");
  process.exit(1);
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL!, options: PG_SESSION_OPTIONS }),
});
const resetFlag = process.argv.includes("--reset-activity");
// Catalog, accounts and tables only – used by the automated test databases.
const skipActivity = process.argv.includes("--no-activity");

const ALL_MODULES: ModuleType[] = [
  "CORE_ORDERING",
  "KITCHEN_DISPLAY",
  "BAR_DISPLAY",
  "RESERVATIONS",
  "ADVANCED_ANALYTICS",
  "MULTILINGUAL_MENU",
  "PROMOTIONS",
  "FLOOR_PLAN",
  "CUSTOMER_FEEDBACK",
];

const hours = (weekdayOpen: string, weekdayClose: string, weekendOpen: string, weekendClose: string) =>
  [0, 1, 2, 3, 4, 5, 6].map((day) => ({
    day,
    open: day >= 5 ? weekendOpen : weekdayOpen,
    close: day >= 4 && day <= 5 ? weekendClose : weekdayClose,
    closed: false,
  }));

const token = () => randomBytes(18).toString("base64url");
const imageUrl = (key: string) =>
  existsSync(path.join(process.cwd(), "public/images/products", `${key}.jpg`)) ? `/images/products/${key}.jpg` : null;

async function upsertUser(email: string, name: string, passwordHash: string, isSuperAdmin = false) {
  return prisma.user.upsert({
    where: { email },
    create: { email, name, passwordHash, isSuperAdmin },
    update: { name, isSuperAdmin, active: true },
  });
}

async function upsertMembership(userId: string, restaurantId: string, role: UserRole) {
  await prisma.restaurantMembership.upsert({
    where: { userId_restaurantId: { userId, restaurantId } },
    create: { userId, restaurantId, role },
    update: { role, active: true },
  });
}

interface RestaurantSeed {
  slug: string;
  name: string;
  businessType: string;
  city: string;
  status: "ACTIVE" | "INACTIVE";
  tables: number;
  settings: {
    description: string;
    logoUrl: string;
    primaryColor: string;
    accentColor: string;
    address: string;
    phone: string;
    email: string;
    openingHours: ReturnType<typeof hours>;
  };
  modules: ModuleType[];
  subscription: {
    priceMinor: number;
    status: "ACTIVE" | "TRIAL" | "EXPIRED";
    startDaysAgo: number;
    expiresInDays: number;
    notes: string;
  };
  menu: SeedCategory[];
}

async function upsertRestaurant(r: RestaurantSeed) {
  const restaurant = await prisma.restaurant.upsert({
    where: { slug: r.slug },
    // Registration date = subscription start, so dates across the admin screens agree.
    create: {
      slug: r.slug,
      name: r.name,
      businessType: r.businessType,
      city: r.city,
      status: r.status,
      createdAt: new Date(Date.now() - r.subscription.startDaysAgo * 24 * 60 * 60_000),
    },
    update: {},
  });
  await prisma.restaurantSettings.upsert({
    where: { restaurantId: restaurant.id },
    create: {
      restaurantId: restaurant.id,
      ...r.settings,
      // Prototype default: scanning the QR code opens the visit, no PIN (configurable in settings).
      requireWaiterOpen: false,
      requireTablePin: false,
    },
    update: {},
  });
  for (const mod of ALL_MODULES) {
    await prisma.restaurantModule.upsert({
      where: { restaurantId_module: { restaurantId: restaurant.id, module: mod } },
      create: { restaurantId: restaurant.id, module: mod, enabled: r.modules.includes(mod) },
      update: {},
    });
  }
  const day = 24 * 60 * 60_000;
  await prisma.subscription.upsert({
    where: { restaurantId: restaurant.id },
    create: {
      restaurantId: restaurant.id,
      monthlyPriceMinor: r.subscription.priceMinor,
      status: r.subscription.status,
      startDate: new Date(Date.now() - r.subscription.startDaysAgo * day),
      expiresAt: new Date(Date.now() + r.subscription.expiresInDays * day),
      trialEndsAt: r.subscription.status === "TRIAL" ? new Date(Date.now() + r.subscription.expiresInDays * day) : null,
      notes: r.subscription.notes,
    },
    update: {},
  });
  for (let n = 1; n <= r.tables; n++) {
    await prisma.table.upsert({
      where: { restaurantId_number: { restaurantId: restaurant.id, number: n } },
      create: {
        restaurantId: restaurant.id,
        number: n,
        name: n > r.tables - 4 && r.tables >= 12 ? `Terasa ${n}` : `Sto ${n}`,
        capacity: n % 5 === 0 ? 6 : n % 3 === 0 ? 2 : 4,
        qrToken: token(),
      },
      update: {},
    });
  }
  let catOrder = 0;
  for (const cat of r.menu) {
    const category = await prisma.category.upsert({
      where: { restaurantId_slug: { restaurantId: restaurant.id, slug: cat.slug } },
      create: {
        restaurantId: restaurant.id,
        name: cat.name,
        slug: cat.slug,
        description: cat.description ?? null,
        sortOrder: ++catOrder,
      },
      update: {},
    });
    let prodOrder = 0;
    for (const p of cat.products) {
      await prisma.product.upsert({
        where: { restaurantId_slug: { restaurantId: restaurant.id, slug: p.slug } },
        create: {
          restaurantId: restaurant.id,
          categoryId: category.id,
          name: p.name,
          slug: p.slug,
          description: p.description,
          priceMinor: p.priceMinor,
          station: p.station,
          popular: p.popular ?? false,
          available: !p.unavailable,
          imageUrl: imageUrl(p.image),
          sortOrder: ++prodOrder,
        },
        // Re-running the seed only fills in images that were downloaded later.
        update: imageUrl(p.image) ? { imageUrl: imageUrl(p.image) } : {},
      });
    }
  }
  return restaurant;
}

const weightsOf = (menu: SeedCategory[]) =>
  Object.fromEntries(menu.flatMap((c) => c.products.map((p) => [p.slug, p.weight ?? 1])));

async function main() {
  console.log("🌱 Seeding SmartOrder …");
  const passwordHash = await hash(DEV_PASSWORD, { memoryCost: 19_456, timeCost: 2, parallelism: 1 });

  await prisma.platformSettings.upsert({
    where: { id: 1 },
    create: {
      id: 1,
      platformName: "SmartOrder",
      supportEmail: "podrska@smartorder.test",
      defaultMonthlyPriceMinor: 4900,
      defaultTrialDays: 14,
    },
    update: {},
  });

  // ── Restaurants ──────────────────────────────────────────────────────────
  const central = await upsertRestaurant({
    slug: "cafe-central",
    name: "Café Central",
    businessType: "Café i lounge bar",
    city: "Sarajevo",
    status: "ACTIVE",
    tables: 20,
    settings: {
      description: "Kafa, doručak i kokteli u srcu Sarajeva.",
      logoUrl: "/logos/cafe-central.svg",
      primaryColor: "#047857",
      accentColor: "#d97706",
      address: "Ferhadija 12, 71000 Sarajevo",
      phone: "+387 33 123 456",
      email: "info@central.test",
      openingHours: hours("07:00", "23:00", "08:00", "00:00"),
    },
    modules: ["CORE_ORDERING", "KITCHEN_DISPLAY", "BAR_DISPLAY"],
    subscription: {
      priceMinor: 7900,
      status: "ACTIVE",
      startDaysAgo: 120,
      expiresInDays: 21,
      notes: "Paket Pro (kuhinja + šank). Plaća mjesečno, virmanski.",
    },
    menu: CENTRAL_MENU,
  });
  const urban = await upsertRestaurant({
    slug: "urban-lounge",
    name: "Urban Lounge",
    businessType: "Lounge & shisha bar",
    city: "Travnik",
    status: "ACTIVE",
    tables: 12,
    settings: {
      description: "Kokteli, nargile i dobra muzika u Travniku.",
      logoUrl: "/logos/urban-lounge.svg",
      primaryColor: "#6d28d9",
      accentColor: "#f59e0b",
      address: "Bosanska 45, 72270 Travnik",
      phone: "+387 30 987 654",
      email: "hello@urban.test",
      openingHours: hours("09:00", "00:00", "10:00", "01:00"),
    },
    modules: ["CORE_ORDERING"],
    subscription: {
      priceMinor: 4900,
      status: "ACTIVE",
      startDaysAgo: 50,
      expiresInDays: 10,
      notes: "Osnovni paket bez kuhinje i šanka. Plaća mjesečno, gotovinom.",
    },
    menu: URBAN_MENU,
  });
  const most = await upsertRestaurant({
    slug: "bistro-most",
    name: "Bistro Most",
    businessType: "Bistro",
    city: "Mostar",
    status: "INACTIVE",
    tables: 6,
    settings: {
      description: "Bistro uz Neretvu.",
      logoUrl: "/logos/bistro-most.svg",
      primaryColor: "#0e7490",
      accentColor: "#f97316",
      address: "Onešćukova 3, 88000 Mostar",
      phone: "+387 36 555 111",
      email: "info@most.test",
      openingHours: hours("08:00", "22:00", "09:00", "23:00"),
    },
    modules: ["CORE_ORDERING"],
    subscription: {
      priceMinor: 4900,
      status: "EXPIRED",
      startDaysAgo: 75,
      expiresInDays: -14,
      notes: "Pretplata istekla – čeka se odluka o produženju.",
    },
    menu: [URBAN_MENU[0]!],
  });

  // ── Users (DEVELOPMENT-ONLY credentials) ─────────────────────────────────
  const admin = await upsertUser("admin@smartorder.test", "Platform Admin", passwordHash, true);
  const staff: [string, string, string, UserRole][] = [
    ["manager@central.test", "Amra Hodžić", central.id, "MANAGER"],
    ["waiter@central.test", "Kenan Mujić", central.id, "WAITER"],
    ["kitchen@central.test", "Haris Begić", central.id, "KITCHEN"],
    ["bar@central.test", "Lejla Softić", central.id, "BAR"],
    ["manager@urban.test", "Emir Kovačević", urban.id, "MANAGER"],
    ["waiter@urban.test", "Selma Delić", urban.id, "WAITER"],
    ["manager@most.test", "Ivana Marić", most.id, "MANAGER"],
  ];
  const users: Record<string, string> = {};
  for (const [email, name, restaurantId, role] of staff) {
    const user = await upsertUser(email, name, passwordHash);
    await upsertMembership(user.id, restaurantId, role);
    users[email] = user.id;
  }

  // ── Audit history (admin "Aktivnost" tab) ────────────────────────────────
  const u = (email: string) => users[email] ?? null;
  const written = [
    await seedAuditTrail(prisma, central.id, [
      {
        at: ago.days(120),
        actor: admin.id,
        action: "restaurant.create",
        entityType: "Restaurant",
        metadata: { name: "Café Central", slug: "cafe-central", manager: "manager@central.test" },
      },
      {
        at: ago.days(120) + 60_000,
        actor: admin.id,
        action: "module.enable",
        entityType: "RestaurantModule",
        metadata: { module: "KITCHEN_DISPLAY" },
      },
      {
        at: ago.days(120) + 90_000,
        actor: admin.id,
        action: "module.enable",
        entityType: "RestaurantModule",
        metadata: { module: "BAR_DISPLAY" },
      },
      {
        at: ago.days(119),
        actor: u("manager@central.test"),
        action: "staff.create",
        entityType: "User",
        metadata: { email: "waiter@central.test", role: "WAITER" },
      },
      {
        at: ago.days(119) + 120_000,
        actor: u("manager@central.test"),
        action: "staff.create",
        entityType: "User",
        metadata: { email: "kitchen@central.test", role: "KITCHEN" },
      },
      {
        at: ago.days(119) + 240_000,
        actor: u("manager@central.test"),
        action: "staff.create",
        entityType: "User",
        metadata: { email: "bar@central.test", role: "BAR" },
      },
      {
        at: ago.days(106),
        actor: admin.id,
        action: "subscription.update",
        entityType: "Subscription",
        metadata: { status: "ACTIVE", monthlyPriceMinor: 7900 },
      },
      {
        at: ago.days(45),
        actor: u("manager@central.test"),
        action: "product.price_change",
        entityType: "Product",
        metadata: { name: "Cappuccino", from: 320, to: 350 },
      },
      {
        at: ago.days(18),
        actor: u("manager@central.test"),
        action: "table.qr_rotated",
        entityType: "Table",
        metadata: { tableNumber: 14 },
      },
      {
        at: ago.days(9),
        actor: u("manager@central.test"),
        action: "product.create",
        entityType: "Product",
        metadata: { name: "Ledena kafa" },
      },
      {
        at: ago.days(3),
        actor: u("manager@central.test"),
        action: "settings.update",
        entityType: "RestaurantSettings",
      },
      {
        at: ago.hours(5),
        actor: u("kitchen@central.test"),
        action: "product.unavailable",
        entityType: "Product",
        metadata: { name: "Pizza Capricciosa" },
      },
      {
        at: ago.hours(3),
        actor: u("bar@central.test"),
        action: "product.unavailable",
        entityType: "Product",
        metadata: { name: "Cijeđena narandža" },
      },
      {
        at: ago.hours(2),
        actor: u("bar@central.test"),
        action: "product.unavailable",
        entityType: "Product",
        metadata: { name: "Salep" },
      },
    ]),
    await seedAuditTrail(prisma, urban.id, [
      {
        at: ago.days(50),
        actor: admin.id,
        action: "restaurant.create",
        entityType: "Restaurant",
        metadata: { name: "Urban Lounge", slug: "urban-lounge", manager: "manager@urban.test" },
      },
      {
        at: ago.days(49),
        actor: u("manager@urban.test"),
        action: "staff.create",
        entityType: "User",
        metadata: { email: "waiter@urban.test", role: "WAITER" },
      },
      {
        at: ago.days(36),
        actor: admin.id,
        action: "subscription.update",
        entityType: "Subscription",
        metadata: { status: "ACTIVE", monthlyPriceMinor: 4900 },
      },
      {
        at: ago.days(12),
        actor: u("manager@urban.test"),
        action: "product.price_change",
        entityType: "Product",
        metadata: { name: "Mojito", from: 800, to: 900 },
      },
    ]),
    await seedAuditTrail(prisma, most.id, [
      {
        at: ago.days(75),
        actor: admin.id,
        action: "restaurant.create",
        entityType: "Restaurant",
        metadata: { name: "Bistro Most", slug: "bistro-most", manager: "manager@most.test" },
      },
      {
        at: ago.days(14),
        actor: admin.id,
        action: "subscription.update",
        entityType: "Subscription",
        metadata: { status: "EXPIRED", monthlyPriceMinor: 4900 },
      },
      {
        at: ago.days(7),
        actor: admin.id,
        action: "restaurant.inactive",
        entityType: "Restaurant",
        metadata: { name: "Bistro Most", slug: "bistro-most", status: "INACTIVE" },
      },
    ]),
  ];
  if (written.some((n) => n > 0)) console.log(`  • audit history: ${written.reduce((a, b) => a + b, 0)} entries`);

  // ── Demo activity ────────────────────────────────────────────────────────
  const centralLive: LiveVisit[] = [
    {
      table: 1,
      openedMinutesAgo: 6,
      orders: [
        {
          minutesAgo: 2,
          state: "PENDING",
          lines: ["cappuccino", "cappuccino", "palacinke"],
          note: "Molimo palačinke bez šećera u prahu.",
        },
      ],
    },
    {
      table: 3,
      openedMinutesAgo: 18,
      orders: [{ minutesAgo: 9, state: "ACCEPTED", lines: ["espresso", "limunada", "cheeseburger", "pomfrit"] }],
    },
    {
      table: 4,
      openedMinutesAgo: 30,
      orders: [
        { minutesAgo: 16, state: "IN_PREPARATION", lines: ["latte-macchiato", "mineralna-voda", "pizza-margherita"] },
      ],
    },
    {
      table: 6,
      openedMinutesAgo: 40,
      orders: [{ minutesAgo: 22, state: "READY", lines: ["mojito", "aperol-spritz"] }],
    },
    {
      table: 7,
      openedMinutesAgo: 95,
      orders: [
        { minutesAgo: 80, state: "DELIVERED" },
        { minutesAgo: 45, state: "DELIVERED" },
      ],
      bill: { minutesAgo: 3, method: "CASH" },
    },
    {
      table: 9,
      openedMinutesAgo: 35,
      orders: [{ minutesAgo: 28, state: "DELIVERED" }],
      call: { minutesAgo: 4, reason: "MENU_QUESTION", note: "Imate li bezglutensku opciju?" },
    },
    {
      table: 10,
      openedMinutesAgo: 50,
      orders: [
        { minutesAgo: 41, state: "REJECTED", lines: ["salep"] },
        { minutesAgo: 36, state: "DELIVERED", lines: ["topla-cokolada", "tiramisu"] },
      ],
    },
    {
      table: 12,
      openedMinutesAgo: 25,
      orders: [{ minutesAgo: 20, state: "DELIVERED", lines: ["bosanska-kafa", "bosanska-kafa"] }],
    },
    {
      table: 15,
      openedMinutesAgo: 120,
      orders: [
        { minutesAgo: 110, state: "DELIVERED" },
        { minutesAgo: 70, state: "DELIVERED" },
      ],
      bill: { minutesAgo: 1, method: "CARD" },
    },
    {
      table: 17,
      openedMinutesAgo: 12,
      orders: [{ minutesAgo: 5, state: "PENDING", lines: ["sarajevsko-pivo", "sarajevsko-pivo", "pomfrit"] }],
    },
  ];
  const urbanLive: LiveVisit[] = [
    {
      table: 2,
      openedMinutesAgo: 8,
      orders: [{ minutesAgo: 3, state: "PENDING", lines: ["mojito", "nargila-jabuka"] }],
    },
    {
      table: 3,
      openedMinutesAgo: 20,
      orders: [{ minutesAgo: 12, state: "ACCEPTED", lines: ["cappuccino", "limunada"] }],
    },
    {
      table: 5,
      openedMinutesAgo: 30,
      orders: [{ minutesAgo: 15, state: "READY", lines: ["aperol-spritz", "nachos"] }],
    },
    {
      table: 6,
      openedMinutesAgo: 60,
      orders: [{ minutesAgo: 50, state: "DELIVERED" }],
      call: { minutesAgo: 2, reason: "ADDITIONAL_ORDER" },
    },
    {
      table: 8,
      openedMinutesAgo: 90,
      orders: [
        { minutesAgo: 80, state: "DELIVERED" },
        { minutesAgo: 40, state: "DELIVERED" },
      ],
      bill: { minutesAgo: 2, method: "CASH" },
    },
  ];

  const plans = [
    {
      restaurant: central,
      seed: 1001,
      visits: [8, 13] as [number, number],
      modules: { kitchen: true, bar: true },
      waiter: users["waiter@central.test"]!,
      weights: weightsOf(CENTRAL_MENU),
      live: centralLive,
    },
    {
      restaurant: urban,
      seed: 2002,
      visits: [4, 7] as [number, number],
      modules: { kitchen: false, bar: false },
      waiter: users["waiter@urban.test"]!,
      weights: weightsOf(URBAN_MENU),
      live: urbanLive,
    },
  ];
  for (const plan of skipActivity ? [] : plans) {
    const existing = await prisma.order.count({ where: { restaurantId: plan.restaurant.id } });
    if (existing > 0 && !resetFlag) {
      console.log(
        `  • ${plan.restaurant.name}: ${existing} orders already present – activity kept (run npm run db:seed:fresh to regenerate)`,
      );
      continue;
    }
    if (existing > 0) await resetActivity(prisma, plan.restaurant.id);
    const stats = await seedActivity(prisma, {
      restaurantId: plan.restaurant.id,
      seed: plan.seed,
      days: 30,
      visitsPerDay: plan.visits,
      modules: plan.modules,
      waiterId: plan.waiter,
      weights: plan.weights,
      live: plan.live,
    });
    console.log(
      `  • ${plan.restaurant.name}: ${stats.orders} orders (${stats.delivered} delivered), ${stats.paidBills} paid bills, ${stats.openVisits} open tables`,
    );
  }

  console.log("\n✅ Seed complete. DEVELOPMENT-ONLY accounts (password: %s):", DEV_PASSWORD);
  console.log("   admin@smartorder.test, manager@central.test, waiter@central.test, kitchen@central.test,");
  console.log("   bar@central.test, manager@urban.test, waiter@urban.test");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
