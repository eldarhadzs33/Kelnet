import "server-only";
import type { OrderStatus, PreparationStation } from "@/generated/prisma/enums";
import { db, type Tx } from "@/server/db";
import { AppError, isUniqueViolation, notFound } from "@/lib/errors";
import { rateLimit } from "@/server/rate-limit";
import { audit } from "@/server/audit";
import type { StaffContext } from "@/server/authorization/context";
import {
  ACTIVE_ORDER_STATUSES,
  assertItemTransition,
  assertOrderTransition,
  deriveOrderStatus,
  priceOrderLines,
  resolveStation,
  type CartLineInput,
  type PricedProduct,
} from "@/features/orders/domain";
import { canHandleStation, stationModules } from "@/features/auth/permissions";
import type { StaffOrderInput, SubmitOrderInput } from "@/features/orders/schemas";
import type { CustomerContext } from "./customer-session.service";
import { openTableSession } from "./customer-session.service";
import { getEnabledModules, getSettingsOrThrow, lockOrder, lockTableSession } from "./tenant";

type Actor = { type: "CUSTOMER" } | { type: "STAFF"; userId: string } | { type: "SYSTEM" };

async function writeHistory(
  tx: Tx,
  input: {
    restaurantId: string;
    orderId: string;
    from: OrderStatus | null;
    to: OrderStatus;
    actor: Actor;
    reason?: string | null;
  },
) {
  await tx.orderStatusHistory.create({
    data: {
      restaurantId: input.restaurantId,
      orderId: input.orderId,
      fromStatus: input.from,
      toStatus: input.to,
      actorType: input.actor.type,
      actorUserId: input.actor.type === "STAFF" ? input.actor.userId : null,
      reason: input.reason ?? null,
    },
  });
}

async function loadPricedProducts(restaurantId: string, lines: readonly CartLineInput[], client: Tx | typeof db = db) {
  const ids = [...new Set(lines.map((l) => l.productId))];
  const products = await client.product.findMany({
    where: { restaurantId, id: { in: ids } },
    include: { category: { select: { active: true, archivedAt: true } } },
  });
  return new Map<string, PricedProduct>(
    products.map((p) => [
      p.id,
      {
        id: p.id,
        name: p.name,
        priceMinor: p.priceMinor,
        station: p.station,
        available: p.available,
        archivedAt: p.archivedAt,
        categoryActive: p.category.active && !p.category.archivedAt,
      },
    ]),
  );
}

async function nextOrderNumber(tx: Tx, restaurantId: string) {
  const r = await tx.restaurant.update({
    where: { id: restaurantId },
    data: { orderCounter: { increment: 1 } },
    select: { orderCounter: true },
  });
  return r.orderCounter;
}

// ─── Customer ───────────────────────────────────────────────────────────────

/**
 * Customer submits the cart. Prices come from the database; the order waits for waiter approval.
 * Idempotent: retrying with the same `idempotencyKey` returns the original order.
 */
export async function submitCustomerOrder(customer: CustomerContext, input: SubmitOrderInput) {
  rateLimit(`order:${customer.customerSessionId}`, 6, 60_000, "Previše narudžbi u kratkom roku.");
  const { restaurantId } = customer;

  const existing = await db.order.findUnique({
    where: { restaurantId_idempotencyKey: { restaurantId, idempotencyKey: input.idempotencyKey } },
    select: { id: true, orderNumber: true, status: true, tableSessionId: true },
  });
  if (existing) {
    if (existing.tableSessionId !== customer.tableSessionId) throw new AppError("CONFLICT", "Neispravan zahtjev.");
    return { ...existing, duplicate: true };
  }

  const [settings, modules] = await Promise.all([getSettingsOrThrow(restaurantId), getEnabledModules(restaurantId)]);
  if (!settings.orderingEnabled || !modules.has("CORE_ORDERING")) {
    throw new AppError("ORDERING_DISABLED", "Naručivanje putem QR koda trenutno nije omogućeno.");
  }

  const pendingCount = await db.order.count({
    where: { restaurantId, tableSessionId: customer.tableSessionId, status: "PENDING" },
  });
  if (pendingCount >= settings.maxPendingOrdersPerSession) {
    throw new AppError(
      "LIMIT_EXCEEDED",
      "Imate narudžbe koje još čekaju potvrdu konobara. Sačekajte potvrdu prije nove narudžbe.",
    );
  }

  const products = await loadPricedProducts(restaurantId, input.items);
  const priced = priceOrderLines(input.items, products, settings);
  const routing = stationModules(modules);

  try {
    return await db.$transaction(async (tx) => {
      // Locks the visit row: serialises against payment/closing of the same table.
      const visit = await lockTableSession(tx, customer.tableSessionId, restaurantId);
      if (visit.status !== "OPEN") {
        throw new AppError("SESSION_EXPIRED", "Ova posjeta je zatvorena. Skenirajte QR kod ponovo.");
      }
      const orderNumber = await nextOrderNumber(tx, restaurantId);
      const order = await tx.order.create({
        data: {
          restaurantId,
          tableSessionId: customer.tableSessionId,
          orderNumber,
          status: "PENDING",
          source: "CUSTOMER",
          customerSessionId: customer.customerSessionId,
          idempotencyKey: input.idempotencyKey,
          note: input.note?.trim() || null,
          totalMinor: priced.totalMinor,
          items: {
            create: priced.lines.map((l) => ({
              productId: l.productId,
              productName: l.productName,
              unitPriceMinor: l.unitPriceMinor,
              quantity: l.quantity,
              lineTotalMinor: l.lineTotalMinor,
              note: l.note,
              productStation: l.productStation,
              station: resolveStation(l.productStation, routing),
              status: "PENDING",
            })),
          },
        },
        select: { id: true, orderNumber: true, status: true, tableSessionId: true },
      });
      await writeHistory(tx, {
        restaurantId,
        orderId: order.id,
        from: null,
        to: "PENDING",
        actor: { type: "CUSTOMER" },
      });
      await tx.tableSession.update({
        where: { id: customer.tableSessionId },
        data: { lastActivityAt: new Date() },
      });
      return { ...order, duplicate: false };
    });
  } catch (error) {
    if (isUniqueViolation(error, "idempotencyKey")) {
      const order = await db.order.findUnique({
        where: { restaurantId_idempotencyKey: { restaurantId, idempotencyKey: input.idempotencyKey } },
        select: { id: true, orderNumber: true, status: true, tableSessionId: true },
      });
      if (order) return { ...order, duplicate: true };
    }
    throw error;
  }
}

/** Customers may withdraw an order only while it still waits for approval. */
export async function cancelCustomerOrder(customer: CustomerContext, orderId: string) {
  return db.$transaction(async (tx) => {
    await lockOrder(tx, orderId, customer.restaurantId);
    const order = await tx.order.findFirst({
      where: { id: orderId, restaurantId: customer.restaurantId, tableSessionId: customer.tableSessionId },
    });
    if (!order) throw notFound("Narudžba");
    if (order.status !== "PENDING") {
      throw new AppError("INVALID_TRANSITION", "Narudžba je već prihvaćena i ne može se otkazati. Pozovite konobara.");
    }
    await tx.order.update({
      where: { id: order.id },
      data: { status: "CANCELLED", cancellationReason: "Gost je otkazao narudžbu." },
    });
    await tx.orderItem.updateMany({ where: { orderId: order.id }, data: { status: "CANCELLED" } });
    await writeHistory(tx, {
      restaurantId: order.restaurantId,
      orderId: order.id,
      from: "PENDING",
      to: "CANCELLED",
      actor: { type: "CUSTOMER" },
      reason: "Gost je otkazao narudžbu.",
    });
    return { id: order.id, status: "CANCELLED" as const };
  });
}

// ─── Staff ──────────────────────────────────────────────────────────────────

async function getOrderForStaff(tx: Tx, ctx: StaffContext, orderId: string) {
  await lockOrder(tx, orderId, ctx.restaurantId);
  const order = await tx.order.findFirst({
    where: { id: orderId, restaurantId: ctx.restaurantId },
    include: { items: true },
  });
  if (!order) throw notFound("Narudžba");
  return order;
}

/** Re-derive the overall order status from its items (call inside a tx after locking the order). */
export async function recomputeOrderStatus(tx: Tx, restaurantId: string, orderId: string, actor: Actor) {
  const order = await tx.order.findFirst({
    where: { id: orderId, restaurantId },
    include: { items: { select: { status: true } } },
  });
  if (!order || !ACTIVE_ORDER_STATUSES.includes(order.status)) return order?.status ?? null;
  const derived = deriveOrderStatus(order.items);
  if (derived === order.status || derived === "DELIVERED" || derived === "CANCELLED") return order.status;
  assertOrderTransition(order.status, derived);
  await tx.order.update({
    where: { id: order.id },
    data: { status: derived, readyAt: derived === "READY" ? new Date() : order.readyAt },
  });
  await writeHistory(tx, { restaurantId, orderId, from: order.status, to: derived, actor });
  return derived;
}

/**
 * Waiter approves an order → items are routed to kitchen/bar (if those modules are enabled)
 * or to the waiter. Nothing is prepared before this approval.
 */
export async function acceptOrder(ctx: StaffContext, orderId: string) {
  return db.$transaction(async (tx) => {
    const order = await getOrderForStaff(tx, ctx, orderId);
    assertOrderTransition(order.status, "ACCEPTED");
    const modules = stationModules(await getEnabledModules(ctx.restaurantId, tx));

    for (const item of order.items) {
      if (item.status !== "PENDING") continue;
      await tx.orderItem.update({
        where: { id: item.id },
        data: { status: "QUEUED", station: resolveStation(item.productStation, modules) },
      });
    }
    await tx.order.update({
      where: { id: order.id },
      data: { status: "ACCEPTED", acceptedAt: new Date(), acceptedByUserId: ctx.userId },
    });
    await writeHistory(tx, {
      restaurantId: ctx.restaurantId,
      orderId: order.id,
      from: order.status,
      to: "ACCEPTED",
      actor: { type: "STAFF", userId: ctx.userId },
    });
    await tx.tableSession.update({ where: { id: order.tableSessionId }, data: { lastActivityAt: new Date() } });
    return { id: order.id, status: "ACCEPTED" as const };
  });
}

export async function rejectOrder(ctx: StaffContext, orderId: string, reason: string) {
  return db.$transaction(async (tx) => {
    const order = await getOrderForStaff(tx, ctx, orderId);
    assertOrderTransition(order.status, "REJECTED");
    await tx.order.update({ where: { id: order.id }, data: { status: "REJECTED", rejectionReason: reason } });
    await tx.orderItem.updateMany({ where: { orderId: order.id }, data: { status: "CANCELLED" } });
    await writeHistory(tx, {
      restaurantId: ctx.restaurantId,
      orderId: order.id,
      from: order.status,
      to: "REJECTED",
      actor: { type: "STAFF", userId: ctx.userId },
      reason,
    });
    await audit(
      {
        restaurantId: ctx.restaurantId,
        actorUserId: ctx.userId,
        action: "order.reject",
        entityType: "Order",
        entityId: order.id,
        metadata: { orderNumber: order.orderNumber, reason },
      },
      tx,
    );
    return { id: order.id, status: "REJECTED" as const };
  });
}

/** Staff cancels an approved (not yet delivered) order, e.g. the guest changed their mind. */
export async function cancelOrder(ctx: StaffContext, orderId: string, reason: string) {
  return db.$transaction(async (tx) => {
    const order = await getOrderForStaff(tx, ctx, orderId);
    assertOrderTransition(order.status, "CANCELLED");
    await tx.order.update({ where: { id: order.id }, data: { status: "CANCELLED", cancellationReason: reason } });
    await tx.orderItem.updateMany({
      where: { orderId: order.id, status: { not: "DELIVERED" } },
      data: { status: "CANCELLED" },
    });
    await writeHistory(tx, {
      restaurantId: ctx.restaurantId,
      orderId: order.id,
      from: order.status,
      to: "CANCELLED",
      actor: { type: "STAFF", userId: ctx.userId },
      reason,
    });
    await audit(
      {
        restaurantId: ctx.restaurantId,
        actorUserId: ctx.userId,
        action: "order.cancel",
        entityType: "Order",
        entityId: order.id,
        metadata: { orderNumber: order.orderNumber, reason, previousStatus: order.status },
      },
      tx,
    );
    return { id: order.id, status: "CANCELLED" as const };
  });
}

/** Waiter hands the order to the guest. Only possible once every item is ready. */
export async function deliverOrder(ctx: StaffContext, orderId: string) {
  return db.$transaction(async (tx) => {
    const order = await getOrderForStaff(tx, ctx, orderId);
    assertOrderTransition(order.status, "DELIVERED");
    const now = new Date();
    await tx.orderItem.updateMany({
      where: { orderId: order.id, status: "READY" },
      data: { status: "DELIVERED", deliveredAt: now },
    });
    await tx.order.update({
      where: { id: order.id },
      data: { status: "DELIVERED", deliveredAt: now, deliveredByUserId: ctx.userId },
    });
    await writeHistory(tx, {
      restaurantId: ctx.restaurantId,
      orderId: order.id,
      from: order.status,
      to: "DELIVERED",
      actor: { type: "STAFF", userId: ctx.userId },
    });
    await tx.tableSession.update({ where: { id: order.tableSessionId }, data: { lastActivityAt: now } });
    return { id: order.id, status: "DELIVERED" as const };
  });
}

/** Kitchen/bar/waiter advances a single item at their own station. */
export async function updateItemStatus(ctx: StaffContext, itemId: string, to: "IN_PROGRESS" | "READY") {
  const item = await db.orderItem.findFirst({
    where: { id: itemId, restaurantId: ctx.restaurantId },
    select: { orderId: true },
  });
  if (!item) throw notFound("Stavka");

  return db.$transaction(async (tx) => {
    await lockOrder(tx, item.orderId, ctx.restaurantId);
    const current = await tx.orderItem.findFirst({
      where: { id: itemId, restaurantId: ctx.restaurantId },
      include: { order: { select: { status: true } } },
    });
    if (!current) throw notFound("Stavka");
    if (!canHandleStation(ctx.role, current.station, ctx.modules)) {
      throw new AppError("FORBIDDEN", "Ova stavka pripada drugoj stanici.");
    }
    if (!ACTIVE_ORDER_STATUSES.includes(current.order.status)) {
      throw new AppError("INVALID_TRANSITION", "Narudžba nije u pripremi.");
    }
    assertItemTransition(current.status, to);
    if (current.status === to) return { id: current.id, status: to, orderStatus: current.order.status };
    const now = new Date();
    await tx.orderItem.update({
      where: { id: current.id },
      data: {
        status: to,
        startedAt: current.startedAt ?? now,
        readyAt: to === "READY" ? now : current.readyAt,
      },
    });
    const orderStatus = await recomputeOrderStatus(tx, ctx.restaurantId, current.orderId, {
      type: "STAFF",
      userId: ctx.userId,
    });
    return { id: current.id, status: to, orderStatus };
  });
}

/** Start or finish all items of one order at one station ("Sve spremno"). */
export async function updateStationItems(
  ctx: StaffContext,
  orderId: string,
  station: PreparationStation,
  action: "START" | "READY",
) {
  if (!canHandleStation(ctx.role, station, ctx.modules)) {
    throw new AppError("FORBIDDEN", "Nemate pristup ovoj stanici.");
  }
  return db.$transaction(async (tx) => {
    const order = await getOrderForStaff(tx, ctx, orderId);
    if (!ACTIVE_ORDER_STATUSES.includes(order.status)) {
      throw new AppError("INVALID_TRANSITION", "Narudžba nije u pripremi.");
    }
    const now = new Date();
    const fromStatuses = action === "START" ? (["QUEUED"] as const) : (["QUEUED", "IN_PROGRESS"] as const);
    const targets = order.items.filter(
      (i) => i.station === station && (fromStatuses as readonly string[]).includes(i.status),
    );
    if (targets.length === 0) return { id: order.id, changed: 0, orderStatus: order.status };
    for (const item of targets) {
      await tx.orderItem.update({
        where: { id: item.id },
        data:
          action === "START"
            ? { status: "IN_PROGRESS", startedAt: now }
            : { status: "READY", readyAt: now, startedAt: item.startedAt ?? now },
      });
    }
    const orderStatus = await recomputeOrderStatus(tx, ctx.restaurantId, order.id, {
      type: "STAFF",
      userId: ctx.userId,
    });
    return { id: order.id, changed: targets.length, orderStatus };
  });
}

/**
 * Waiter enters an order on behalf of guests (e.g. ordered verbally). Opens the visit if needed.
 * Staff orders are approved immediately and routed to the stations.
 */
export async function createStaffOrder(ctx: StaffContext, input: StaffOrderInput) {
  const table = await db.table.findFirst({
    where: { id: input.tableId, restaurantId: ctx.restaurantId, active: true },
  });
  if (!table) throw notFound("Sto");
  const [settings, modules] = await Promise.all([
    getSettingsOrThrow(ctx.restaurantId),
    getEnabledModules(ctx.restaurantId),
  ]);
  const products = await loadPricedProducts(ctx.restaurantId, input.items);
  const priced = priceOrderLines(input.items, products, {
    maxItemQuantity: Math.max(settings.maxItemQuantity, 99),
    maxOrderValueMinor: Number.MAX_SAFE_INTEGER,
  });
  const routing = stationModules(modules);

  return db.$transaction(async (tx) => {
    const { session } = await openTableSession(tx, {
      restaurantId: ctx.restaurantId,
      tableId: table.id,
      openedByUserId: ctx.userId,
      withPin: settings.requireTablePin,
    });
    const now = new Date();
    const orderNumber = await nextOrderNumber(tx, ctx.restaurantId);
    const order = await tx.order.create({
      data: {
        restaurantId: ctx.restaurantId,
        tableSessionId: session.id,
        orderNumber,
        status: "ACCEPTED",
        source: "STAFF",
        createdByUserId: ctx.userId,
        acceptedAt: now,
        acceptedByUserId: ctx.userId,
        note: input.note?.trim() || null,
        totalMinor: priced.totalMinor,
        items: {
          create: priced.lines.map((l) => ({
            productId: l.productId,
            productName: l.productName,
            unitPriceMinor: l.unitPriceMinor,
            quantity: l.quantity,
            lineTotalMinor: l.lineTotalMinor,
            note: l.note,
            productStation: l.productStation,
            station: resolveStation(l.productStation, routing),
            status: "QUEUED",
          })),
        },
      },
      select: { id: true, orderNumber: true, status: true },
    });
    await writeHistory(tx, {
      restaurantId: ctx.restaurantId,
      orderId: order.id,
      from: null,
      to: "ACCEPTED",
      actor: { type: "STAFF", userId: ctx.userId },
      reason: "Ručna narudžba konobara",
    });
    await tx.tableSession.update({ where: { id: session.id }, data: { lastActivityAt: now } });
    return order;
  });
}
