import "server-only";
import type { PreparationStation } from "@/generated/prisma/enums";
import { db } from "@/server/db";
import { AppError, notFound } from "@/lib/errors";
import { audit } from "@/server/audit";
import type { StaffContext } from "@/server/authorization/context";
import { canHandleStation } from "@/features/auth/permissions";

export type BoardColumn = "NEW" | "IN_PROGRESS" | "READY";

export interface BoardTicket {
  orderId: string;
  orderNumber: number;
  tableNumber: number;
  tableName: string;
  orderNote: string | null;
  acceptedAt: string;
  column: BoardColumn;
  items: {
    id: string;
    productName: string;
    quantity: number;
    note: string | null;
    status: "QUEUED" | "IN_PROGRESS" | "READY";
  }[];
  /** Items of the same order handled at other stations (for context only). */
  otherStations: { station: PreparationStation; total: number; ready: number }[];
}

function ticketColumn(statuses: string[]): BoardColumn {
  if (statuses.every((s) => s === "READY")) return "READY";
  if (statuses.some((s) => s === "IN_PROGRESS" || s === "READY")) return "IN_PROGRESS";
  return "NEW";
}

/**
 * Kanban board for one preparation station. Only approved orders appear here; tickets are
 * sorted oldest-first so the longest-waiting guests are served first.
 */
export async function getStationBoard(ctx: StaffContext, station: PreparationStation) {
  if (!canHandleStation(ctx.role, station, ctx.modules))
    throw new AppError("FORBIDDEN", "Nemate pristup ovoj stanici.");
  const orders = await db.order.findMany({
    where: {
      restaurantId: ctx.restaurantId,
      status: { in: ["ACCEPTED", "IN_PREPARATION", "READY"] },
      items: { some: { station, status: { in: ["QUEUED", "IN_PROGRESS", "READY"] } } },
    },
    orderBy: { acceptedAt: "asc" },
    include: {
      tableSession: { include: { table: { select: { number: true, name: true } } } },
      items: { orderBy: { createdAt: "asc" } },
    },
  });

  const tickets: BoardTicket[] = orders.map((o) => {
    const mine = o.items.filter((i) => i.station === station && i.status !== "CANCELLED");
    const others = new Map<PreparationStation, { total: number; ready: number }>();
    for (const i of o.items) {
      if (i.station === station || i.status === "CANCELLED") continue;
      const entry = others.get(i.station) ?? { total: 0, ready: 0 };
      entry.total += 1;
      if (i.status === "READY" || i.status === "DELIVERED") entry.ready += 1;
      others.set(i.station, entry);
    }
    return {
      orderId: o.id,
      orderNumber: o.orderNumber,
      tableNumber: o.tableSession.table.number,
      tableName: o.tableSession.table.name,
      orderNote: o.note,
      acceptedAt: (o.acceptedAt ?? o.createdAt).toISOString(),
      column: ticketColumn(mine.map((i) => i.status)),
      items: mine.map((i) => ({
        id: i.id,
        productName: i.productName,
        quantity: i.quantity,
        note: i.note,
        status: i.status as "QUEUED" | "IN_PROGRESS" | "READY",
      })),
      otherStations: [...others.entries()].map(([s, v]) => ({ station: s, ...v })),
    };
  });

  return { station, tickets };
}

/** Recently completed tickets of a station (last 12 hours). */
export async function getStationHistory(ctx: StaffContext, station: PreparationStation) {
  if (!canHandleStation(ctx.role, station, ctx.modules))
    throw new AppError("FORBIDDEN", "Nemate pristup ovoj stanici.");
  const since = new Date(Date.now() - 12 * 60 * 60_000);
  const items = await db.orderItem.findMany({
    where: {
      restaurantId: ctx.restaurantId,
      station,
      status: { in: ["READY", "DELIVERED"] },
      readyAt: { gte: since },
      order: { status: "DELIVERED" },
    },
    orderBy: { readyAt: "desc" },
    take: 200,
    include: {
      order: {
        select: {
          id: true,
          orderNumber: true,
          acceptedAt: true,
          deliveredAt: true,
          tableSession: { select: { table: { select: { number: true } } } },
        },
      },
    },
  });
  const grouped = new Map<
    string,
    {
      orderId: string;
      orderNumber: number;
      tableNumber: number;
      acceptedAt: string | null;
      readyAt: string;
      deliveredAt: string | null;
      items: { productName: string; quantity: number }[];
    }
  >();
  for (const i of items) {
    const g = grouped.get(i.orderId) ?? {
      orderId: i.orderId,
      orderNumber: i.order.orderNumber,
      tableNumber: i.order.tableSession.table.number,
      acceptedAt: i.order.acceptedAt?.toISOString() ?? null,
      readyAt: i.readyAt!.toISOString(),
      deliveredAt: i.order.deliveredAt?.toISOString() ?? null,
      items: [],
    };
    g.items.push({ productName: i.productName, quantity: i.quantity });
    grouped.set(i.orderId, g);
  }
  return [...grouped.values()].slice(0, 50);
}

/** Products a station may toggle (kitchen → kitchen products, bar → bar products). */
export async function getStationProducts(ctx: StaffContext, station: PreparationStation) {
  if (!canHandleStation(ctx.role, station, ctx.modules))
    throw new AppError("FORBIDDEN", "Nemate pristup ovoj stanici.");
  return db.product.findMany({
    where: { restaurantId: ctx.restaurantId, station, archivedAt: null },
    orderBy: [{ category: { sortOrder: "asc" } }, { sortOrder: "asc" }],
    select: { id: true, name: true, available: true, category: { select: { name: true } } },
  });
}

/**
 * Mark a product (un)available. Kitchen/bar staff can only change products of their own station;
 * managers and waiters (for waiter-station products) per `canOperateStation`.
 */
export async function setProductAvailability(ctx: StaffContext, productId: string, available: boolean) {
  const product = await db.product.findFirst({ where: { id: productId, restaurantId: ctx.restaurantId } });
  if (!product) throw notFound("Proizvod");
  if (!canHandleStation(ctx.role, product.station, ctx.modules)) {
    throw new AppError("FORBIDDEN", "Ovaj proizvod pripada drugoj stanici.");
  }
  await db.product.update({ where: { id: product.id }, data: { available } });
  await audit({
    restaurantId: ctx.restaurantId,
    actorUserId: ctx.userId,
    action: available ? "product.available" : "product.unavailable",
    entityType: "Product",
    entityId: product.id,
    metadata: { name: product.name },
  });
  return { id: product.id, available };
}
