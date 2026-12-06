/**
 * Deterministic demo-activity generator: 30 days of paid visits plus a realistic "right now"
 * state (pending / accepted / in-preparation / ready / delivered / rejected orders, waiter calls,
 * bill requests). All totals are internally consistent and every status history follows the
 * allowed state machine.
 */
import { randomUUID } from "node:crypto";
import type { PrismaClient } from "../../src/generated/prisma/client";
import type {
  OrderItemStatus,
  OrderStatus,
  PaymentMethod,
  PreparationStation,
  ServiceRequestReason,
} from "../../src/generated/prisma/enums";
import { businessDaysAgo } from "../../src/lib/time";

type Rng = () => number;

export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const MIN = 60_000;

/** Plausible guest note for a product (only some products get one). */
function itemNote(slug: string): string | null {
  if (/espresso|macchiato|cappuccino|latte|flat-white|kafa|caj|kakao|cokolada/.test(slug)) return "Bez šećera";
  if (/cola|sok|limunada|ledeni|fanta|sprite|tonic|cijedjen|narandza/.test(slug)) return "Bez leda";
  if (/burger|sendvic|cevapi|pljeskavica|pizza|tost|omlet|salata|wrap/.test(slug)) return "Bez luka";
  if (/spritz|mojito|gin|koktel|negroni/.test(slug)) return "Manje leda";
  return null;
}

interface ProductRow {
  id: string;
  slug: string;
  name: string;
  priceMinor: number;
  station: PreparationStation;
  available: boolean;
  weight: number;
}

interface Ctx {
  restaurantId: string;
  rng: Rng;
  products: ProductRow[];
  tables: { id: string; number: number }[];
  modules: { kitchen: boolean; bar: boolean };
  waiterId: string;
  stationUsers: Partial<Record<PreparationStation, string>>;
}

const routed = (station: PreparationStation, m: Ctx["modules"]): PreparationStation =>
  station === "KITCHEN"
    ? m.kitchen
      ? "KITCHEN"
      : "WAITER"
    : station === "BAR"
      ? m.bar
        ? "BAR"
        : "WAITER"
      : "WAITER";

// Accumulated rows
interface Rows {
  sessions: (Record<string, unknown> & { status: string })[];
  bills: (Record<string, unknown> & { status: string })[];
  orders: (Record<string, unknown> & { createdAt: Date; id: string })[];
  items: Record<string, unknown>[];
  history: Record<string, unknown>[];
  requests: Record<string, unknown>[];
  payments: Record<string, unknown>[];
}

const REJECT_REASONS = [
  "Proizvod je upravo nestao, molimo odaberite drugi.",
  "Kuhinja je zatvorena za večeras.",
  "Duplirana narudžba – već je unesena.",
];

function pickWeighted(rng: Rng, products: ProductRow[]): ProductRow {
  const total = products.reduce((s, p) => s + p.weight, 0);
  let r = rng() * total;
  for (const p of products) {
    r -= p.weight;
    if (r <= 0) return p;
  }
  return products[products.length - 1]!;
}

const between = (rng: Rng, min: number, max: number) => min + Math.floor(rng() * (max - min + 1));

function buildLines(ctx: Ctx, onlyAvailable: boolean, forced?: string[]) {
  const pool = ctx.products.filter((p) => !onlyAvailable || p.available);
  const chosen: ProductRow[] = forced
    ? forced.map((slug) => pool.find((p) => p.slug === slug)).filter((p): p is ProductRow => Boolean(p))
    : Array.from({ length: between(ctx.rng, 1, 4) }, () => pickWeighted(ctx.rng, pool));
  const merged = new Map<string, { product: ProductRow; quantity: number }>();
  for (const p of chosen) {
    const e = merged.get(p.id) ?? { product: p, quantity: 0 };
    e.quantity += forced ? 1 : ctx.rng() < 0.75 ? 1 : between(ctx.rng, 2, 3);
    merged.set(p.id, e);
  }
  return [...merged.values()];
}

type LiveState = "PENDING" | "ACCEPTED" | "IN_PREPARATION" | "READY" | "DELIVERED" | "REJECTED";

/** Create one order with items and a valid status history. */
function addOrder(
  ctx: Ctx,
  rows: Rows,
  input: {
    tableSessionId: string;
    createdAt: Date;
    state: LiveState;
    source?: "CUSTOMER" | "STAFF";
    lines?: string[];
    note?: string | null;
    onlyAvailable?: boolean;
  },
): { id: string; totalMinor: number; status: OrderStatus; finishedAt: Date } {
  const { rng } = ctx;
  const id = randomUUID();
  const lines = buildLines(ctx, input.onlyAvailable ?? false, input.lines);
  if (lines.length === 0)
    throw new Error(`Seed order has no orderable lines: ${input.lines?.join(", ") ?? "(random)"}`);
  const source = input.source ?? (rng() < 0.85 ? "CUSTOMER" : "STAFF");
  const createdAt = input.createdAt;
  const acceptedAt = new Date(createdAt.getTime() + between(rng, 1, 3) * MIN);
  let total = 0;
  let maxReady = acceptedAt.getTime();
  let minStart = Number.MAX_SAFE_INTEGER;
  const state = input.state;
  const stationsInOrder = new Set(lines.map((l) => routed(l.product.station, ctx.modules)));

  lines.forEach((line, index) => {
    const station = routed(line.product.station, ctx.modules);
    const lineTotal = line.product.priceMinor * line.quantity;
    total += lineTotal;
    const prepMinutes = line.product.station === "KITCHEN" ? between(rng, 8, 18) : between(rng, 2, 6);
    const startedAt = new Date(acceptedAt.getTime() + between(rng, 0, 3) * MIN);
    const readyAt = new Date(startedAt.getTime() + prepMinutes * MIN);
    let status: OrderItemStatus;
    switch (state) {
      case "PENDING":
        status = "PENDING";
        break;
      case "REJECTED":
        status = "CANCELLED";
        break;
      case "ACCEPTED":
        status = "QUEUED";
        break;
      case "IN_PREPARATION":
        // Bar finishes first; kitchen still cooking. With a single station: first item in progress.
        status =
          stationsInOrder.size > 1 && stationsInOrder.has("KITCHEN")
            ? station === "KITCHEN"
              ? "IN_PROGRESS"
              : "READY"
            : index === 0
              ? "IN_PROGRESS"
              : "QUEUED";
        break;
      case "READY":
        status = "READY";
        break;
      case "DELIVERED":
        status = "DELIVERED";
        break;
    }
    const started = ["IN_PROGRESS", "READY", "DELIVERED"].includes(status);
    const ready = ["READY", "DELIVERED"].includes(status);
    if (started) minStart = Math.min(minStart, startedAt.getTime());
    if (ready) maxReady = Math.max(maxReady, readyAt.getTime());
    rows.items.push({
      id: randomUUID(),
      restaurantId: ctx.restaurantId,
      orderId: id,
      productId: line.product.id,
      productName: line.product.name,
      unitPriceMinor: line.product.priceMinor,
      quantity: line.quantity,
      lineTotalMinor: lineTotal,
      note: index === 0 && rng() < 0.12 ? itemNote(line.product.slug) : null,
      productStation: line.product.station,
      station,
      status,
      startedAt: started ? startedAt : null,
      readyAt: ready ? readyAt : null,
      deliveredAt: status === "DELIVERED" ? new Date(readyAt.getTime() + between(rng, 1, 3) * MIN) : null,
      createdAt,
      updatedAt: createdAt,
    });
  });

  const readyAt = new Date(maxReady);
  const deliveredAt = new Date(maxReady + between(rng, 1, 4) * MIN);
  const status: OrderStatus = state;
  const accepted = state !== "PENDING" && state !== "REJECTED";
  const waiterActor = { actorType: "STAFF", actorUserId: ctx.waiterId };

  const history: {
    from: OrderStatus | null;
    to: OrderStatus;
    at: Date;
    actor: Record<string, unknown>;
    reason?: string;
  }[] = [];
  if (source === "CUSTOMER") {
    history.push({ from: null, to: "PENDING", at: createdAt, actor: { actorType: "CUSTOMER", actorUserId: null } });
    if (accepted) history.push({ from: "PENDING", to: "ACCEPTED", at: acceptedAt, actor: waiterActor });
  } else if (accepted) {
    history.push({ from: null, to: "ACCEPTED", at: createdAt, actor: waiterActor, reason: "Ručna narudžba konobara" });
  }
  const rejectionReason = state === "REJECTED" ? REJECT_REASONS[between(rng, 0, REJECT_REASONS.length - 1)]! : null;
  if (state === "REJECTED") {
    history.push({ from: "PENDING", to: "REJECTED", at: acceptedAt, actor: waiterActor, reason: rejectionReason! });
  }
  if (["IN_PREPARATION", "READY", "DELIVERED"].includes(state) && minStart !== Number.MAX_SAFE_INTEGER) {
    history.push({ from: "ACCEPTED", to: "IN_PREPARATION", at: new Date(minStart), actor: waiterActor });
  }
  if (state === "READY" || state === "DELIVERED") {
    const prev = minStart !== Number.MAX_SAFE_INTEGER ? "IN_PREPARATION" : "ACCEPTED";
    history.push({ from: prev, to: "READY", at: readyAt, actor: waiterActor });
  }
  if (state === "DELIVERED") history.push({ from: "READY", to: "DELIVERED", at: deliveredAt, actor: waiterActor });

  for (const h of history) {
    rows.history.push({
      id: randomUUID(),
      restaurantId: ctx.restaurantId,
      orderId: id,
      fromStatus: h.from,
      toStatus: h.to,
      reason: h.reason ?? null,
      createdAt: h.at,
      ...h.actor,
    });
  }

  rows.orders.push({
    id,
    restaurantId: ctx.restaurantId,
    tableSessionId: input.tableSessionId,
    orderNumber: 0, // assigned chronologically later
    status,
    source,
    createdByUserId: source === "STAFF" ? ctx.waiterId : null,
    note: input.note ?? null,
    totalMinor: total,
    rejectionReason,
    acceptedAt: accepted ? (source === "STAFF" ? createdAt : acceptedAt) : null,
    acceptedByUserId: accepted ? ctx.waiterId : null,
    readyAt: state === "READY" || state === "DELIVERED" ? readyAt : null,
    deliveredAt: state === "DELIVERED" ? deliveredAt : null,
    deliveredByUserId: state === "DELIVERED" ? ctx.waiterId : null,
    createdAt,
    updatedAt: state === "DELIVERED" ? deliveredAt : createdAt,
  });

  return {
    id,
    totalMinor: accepted ? total : 0,
    status,
    finishedAt: state === "DELIVERED" ? deliveredAt : acceptedAt,
  };
}

function addRequest(
  ctx: Ctx,
  rows: Rows,
  input: {
    tableSessionId: string;
    type: "CALL_WAITER" | "BILL";
    createdAt: Date;
    open: boolean;
    reason?: ServiceRequestReason;
    paymentMethod?: PaymentMethod;
    note?: string | null;
    resolvedAt?: Date;
  },
) {
  rows.requests.push({
    id: randomUUID(),
    restaurantId: ctx.restaurantId,
    tableSessionId: input.tableSessionId,
    type: input.type,
    reason: input.reason ?? null,
    paymentMethod: input.paymentMethod ?? null,
    note: input.note ?? null,
    status: input.open ? "OPEN" : "RESOLVED",
    openKey: input.open ? `${input.tableSessionId}:${input.type}` : null,
    resolvedByUserId: input.open ? null : ctx.waiterId,
    createdAt: input.createdAt,
    resolvedAt: input.open ? null : (input.resolvedAt ?? input.createdAt),
  });
}

/** Generate historical (closed & paid) visits for the last `days` days. */
function generateHistory(ctx: Ctx, rows: Rows, days: number, visitsPerDay: [number, number], now: Date) {
  const { rng } = ctx;
  for (let daysAgo = days; daysAgo >= 0; daysAgo--) {
    const dayStart = businessDaysAgo(daysAgo, now);
    const weekday = new Date(dayStart.getTime() + 12 * 60 * MIN).getUTCDay(); // 5 = Fri, 6 = Sat
    const boost = weekday === 5 || weekday === 6 ? 1.35 : 1;
    const visits = Math.round(between(rng, visitsPerDay[0], visitsPerDay[1]) * boost);

    for (let v = 0; v < visits; v++) {
      const openAt = new Date(dayStart.getTime() + (8 * 60 + Math.floor(rng() * 13 * 60)) * MIN);
      const table = ctx.tables[between(rng, 0, ctx.tables.length - 1)]!;
      const sessionId = randomUUID();
      const orderCount = rng() < 0.6 ? 1 : rng() < 0.75 ? 2 : 3;
      let t = new Date(openAt.getTime() + between(rng, 2, 6) * MIN);
      const results: ReturnType<typeof addOrder>[] = [];
      const pendingRows = {
        ...rows,
        orders: [] as Rows["orders"],
        items: [] as Rows["items"],
        history: [] as Rows["history"],
      };

      for (let o = 0; o < orderCount; o++) {
        const state: LiveState = rng() < 0.04 ? "REJECTED" : "DELIVERED";
        const r = addOrder(ctx, pendingRows as Rows, { tableSessionId: sessionId, createdAt: t, state });
        results.push(r);
        t = new Date(r.finishedAt.getTime() + between(rng, 10, 45) * MIN);
      }
      const lastDelivered = results.reduce((a, r) => (r.finishedAt > a ? r.finishedAt : a), openAt);
      const billRequestedAt = new Date(lastDelivered.getTime() + between(rng, 10, 40) * MIN);
      const paidAt = new Date(billRequestedAt.getTime() + between(rng, 2, 8) * MIN);
      if (paidAt.getTime() > now.getTime() - 30 * MIN) continue; // would be in the future – skip

      rows.orders.push(...pendingRows.orders);
      rows.items.push(...pendingRows.items);
      rows.history.push(...pendingRows.history);

      const total = results.reduce((s, r) => s + r.totalMinor, 0);
      const method: PaymentMethod = rng() < 0.58 ? "CASH" : "CARD";
      const billId = randomUUID();
      rows.sessions.push({
        id: sessionId,
        restaurantId: ctx.restaurantId,
        tableId: table.id,
        status: "CLOSED",
        activeTableKey: null,
        openedAt: openAt,
        closedAt: paidAt,
        closedByUserId: ctx.waiterId,
        lastActivityAt: paidAt,
      });
      if (total > 0) {
        rows.bills.push({
          id: billId,
          restaurantId: ctx.restaurantId,
          tableSessionId: sessionId,
          status: "PAID",
          requestedPaymentMethod: method,
          requestedAt: billRequestedAt,
          totalMinor: total,
          paidAt,
          closedByUserId: ctx.waiterId,
          createdAt: openAt,
          updatedAt: paidAt,
        });
        rows.payments.push({
          id: randomUUID(),
          restaurantId: ctx.restaurantId,
          billId,
          method,
          amountMinor: total,
          receivedByUserId: ctx.waiterId,
          createdAt: paidAt,
        });
        addRequest(ctx, rows, {
          tableSessionId: sessionId,
          type: "BILL",
          createdAt: billRequestedAt,
          open: false,
          paymentMethod: method,
          resolvedAt: paidAt,
        });
      } else {
        rows.bills.push({
          id: billId,
          restaurantId: ctx.restaurantId,
          tableSessionId: sessionId,
          status: "CANCELLED",
          totalMinor: 0,
          createdAt: openAt,
          updatedAt: paidAt,
        });
      }
      if (rng() < 0.15) {
        addRequest(ctx, rows, {
          tableSessionId: sessionId,
          type: "CALL_WAITER",
          createdAt: new Date(openAt.getTime() + 5 * MIN),
          open: false,
          reason: (["ADDITIONAL_ORDER", "MENU_QUESTION", "NEED_HELP"] as const)[between(rng, 0, 2)],
          resolvedAt: new Date(openAt.getTime() + 8 * MIN),
        });
      }
    }
  }
}

export interface LiveVisit {
  table: number;
  openedMinutesAgo: number;
  orders: { minutesAgo: number; state: LiveState; lines?: string[]; note?: string; source?: "CUSTOMER" | "STAFF" }[];
  call?: { minutesAgo: number; reason: ServiceRequestReason; note?: string };
  bill?: { minutesAgo: number; method: PaymentMethod };
}

function generateLive(ctx: Ctx, rows: Rows, visits: LiveVisit[], now: Date) {
  for (const visit of visits) {
    const table = ctx.tables.find((t) => t.number === visit.table);
    if (!table) continue;
    const sessionId = randomUUID();
    const openedAt = new Date(now.getTime() - visit.openedMinutesAgo * MIN);
    let lastActivity = openedAt;
    for (const o of visit.orders) {
      const createdAt = new Date(now.getTime() - o.minutesAgo * MIN);
      addOrder(ctx, rows, {
        tableSessionId: sessionId,
        createdAt,
        state: o.state,
        lines: o.lines,
        note: o.note,
        source: o.source ?? "CUSTOMER",
        // A rejected order is usually for something that just ran out, so it may name an unavailable product.
        onlyAvailable: o.state !== "REJECTED",
      });
      if (createdAt > lastActivity) lastActivity = createdAt;
    }
    if (visit.call) {
      const at = new Date(now.getTime() - visit.call.minutesAgo * MIN);
      addRequest(ctx, rows, {
        tableSessionId: sessionId,
        type: "CALL_WAITER",
        createdAt: at,
        open: true,
        reason: visit.call.reason,
        note: visit.call.note,
      });
      if (at > lastActivity) lastActivity = at;
    }
    if (visit.bill) {
      const at = new Date(now.getTime() - visit.bill.minutesAgo * MIN);
      addRequest(ctx, rows, {
        tableSessionId: sessionId,
        type: "BILL",
        createdAt: at,
        open: true,
        paymentMethod: visit.bill.method,
      });
      if (at > lastActivity) lastActivity = at;
    }
    rows.sessions.push({
      id: sessionId,
      restaurantId: ctx.restaurantId,
      tableId: table.id,
      status: "OPEN",
      activeTableKey: table.id,
      openedAt,
      lastActivityAt: lastActivity,
    });
    rows.bills.push({
      id: randomUUID(),
      restaurantId: ctx.restaurantId,
      tableSessionId: sessionId,
      status: visit.bill ? "PAYMENT_REQUESTED" : "OPEN",
      requestedPaymentMethod: visit.bill?.method ?? null,
      requestedAt: visit.bill ? new Date(now.getTime() - visit.bill.minutesAgo * MIN) : null,
      totalMinor: 0,
      createdAt: openedAt,
      updatedAt: openedAt,
    });
  }
}

export async function resetActivity(prisma: PrismaClient, restaurantId: string) {
  await prisma.$transaction([
    prisma.payment.deleteMany({ where: { restaurantId } }),
    prisma.serviceRequest.deleteMany({ where: { restaurantId } }),
    prisma.orderStatusHistory.deleteMany({ where: { restaurantId } }),
    prisma.orderItem.deleteMany({ where: { restaurantId } }),
    prisma.order.deleteMany({ where: { restaurantId } }),
    prisma.bill.deleteMany({ where: { restaurantId } }),
    prisma.customerSession.deleteMany({ where: { restaurantId } }),
    prisma.tableSession.deleteMany({ where: { restaurantId } }),
    prisma.restaurant.update({ where: { id: restaurantId }, data: { orderCounter: 0 } }),
  ]);
}

export async function seedActivity(
  prisma: PrismaClient,
  input: {
    restaurantId: string;
    seed: number;
    days: number;
    visitsPerDay: [number, number];
    modules: { kitchen: boolean; bar: boolean };
    waiterId: string;
    weights: Record<string, number>;
    live: LiveVisit[];
  },
) {
  const now = new Date();
  const [products, tables] = await Promise.all([
    prisma.product.findMany({ where: { restaurantId: input.restaurantId, archivedAt: null } }),
    prisma.table.findMany({ where: { restaurantId: input.restaurantId, active: true }, orderBy: { number: "asc" } }),
  ]);
  const ctx: Ctx = {
    restaurantId: input.restaurantId,
    rng: mulberry32(input.seed),
    products: products.map((p) => ({
      id: p.id,
      slug: p.slug,
      name: p.name,
      priceMinor: p.priceMinor,
      station: p.station,
      available: p.available,
      weight: input.weights[p.slug] ?? 1,
    })),
    tables: tables.map((t) => ({ id: t.id, number: t.number })),
    modules: input.modules,
    waiterId: input.waiterId,
    stationUsers: {},
  };
  const rows: Rows = { sessions: [], bills: [], orders: [], items: [], history: [], requests: [], payments: [] };

  generateHistory(ctx, rows, input.days, input.visitsPerDay, now);
  generateLive(ctx, rows, input.live, now);

  // Chronological order numbers.
  rows.orders.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  rows.orders.forEach((o, i) => (o.orderNumber = i + 1));

  const chunk = <T>(arr: T[], size = 1000) =>
    Array.from({ length: Math.ceil(arr.length / size) }, (_, i) => arr.slice(i * size, i * size + size));

  /* eslint-disable @typescript-eslint/no-explicit-any */
  for (const c of chunk(rows.sessions)) await prisma.tableSession.createMany({ data: c as any });
  for (const c of chunk(rows.bills)) await prisma.bill.createMany({ data: c as any });
  for (const c of chunk(rows.orders)) await prisma.order.createMany({ data: c as any });
  for (const c of chunk(rows.items)) await prisma.orderItem.createMany({ data: c as any });
  for (const c of chunk(rows.history)) await prisma.orderStatusHistory.createMany({ data: c as any });
  for (const c of chunk(rows.requests)) await prisma.serviceRequest.createMany({ data: c as any });
  for (const c of chunk(rows.payments)) await prisma.payment.createMany({ data: c as any });
  /* eslint-enable @typescript-eslint/no-explicit-any */

  await prisma.restaurant.update({
    where: { id: input.restaurantId },
    data: { orderCounter: rows.orders.length },
  });

  return {
    orders: rows.orders.length,
    delivered: rows.orders.filter((o) => o.status === "DELIVERED").length,
    paidBills: rows.bills.filter((b) => b.status === "PAID").length,
    openVisits: rows.sessions.filter((s) => s.status === "OPEN").length,
  };
}
