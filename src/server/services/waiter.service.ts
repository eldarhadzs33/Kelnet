import "server-only";
import { db } from "@/server/db";
import { AppError, notFound } from "@/lib/errors";
import { audit } from "@/server/audit";
import type { StaffContext } from "@/server/authorization/context";
import { calculateBillTotal } from "@/features/billing/domain";
import { deriveTableStatus, generatePin, TABLE_STATUS_META, type TableLiveStatus } from "@/features/tables/domain";
import { TERMINAL_ORDER_STATUSES } from "@/features/orders/domain";
import { startOfBusinessDay } from "@/lib/time";
import { SERVICE_REASON_LABEL } from "@/lib/labels";
import { openTableSession } from "./customer-session.service";
import { getSettingsOrThrow } from "./tenant";
import { getCurrentSections } from "./shift.service";
import { describeTableNumbers, inRange } from "@/features/shifts/domain";

export interface WaiterTableCard {
  id: string;
  number: number;
  name: string;
  capacity: number;
  status: TableLiveStatus;
  sessionId: string | null;
  activeOrderCount: number;
  pendingOrderCount: number;
  readyOrderCount: number;
  billTotalMinor: number;
  lastActivityAt: string | null;
  openCallCount: number;
  billRequested: { method: string | null } | null;
  pin: string | null;
  /** Who serves this table in the current shift(s); empty when it is in nobody's section. */
  section: { names: string[]; mine: boolean };
}

export interface WaiterAlert {
  id: string;
  kind: "NEW_ORDER" | "READY" | "CALL_WAITER" | "BILL";
  tableId: string;
  tableNumber: number;
  createdAt: string;
  title: string;
  detail: string | null;
  orderId?: string;
  requestId?: string;
}

/** Everything the waiter dashboard needs in one round-trip (polled every ~1.5 s). */
export async function getWaiterOverview(ctx: StaffContext) {
  const today = startOfBusinessDay();
  const [tables, completedToday, sections] = await Promise.all([
    db.table.findMany({
      where: { restaurantId: ctx.restaurantId, active: true },
      orderBy: { number: "asc" },
      include: {
        sessions: {
          where: { status: "OPEN" },
          take: 1,
          include: {
            orders: {
              select: {
                id: true,
                orderNumber: true,
                status: true,
                totalMinor: true,
                createdAt: true,
                updatedAt: true,
                readyAt: true,
                _count: { select: { items: true } },
              },
            },
            serviceRequests: { where: { status: "OPEN" } },
            bill: { select: { id: true, status: true, requestedPaymentMethod: true } },
          },
        },
      },
    }),
    db.order.count({
      where: { restaurantId: ctx.restaurantId, status: "DELIVERED", deliveredAt: { gte: today } },
    }),
    getCurrentSections(ctx),
  ]);
  const sectionOf = (tableNumber: number) => {
    const covering = sections.assignments.filter((a) => inRange(tableNumber, a));
    return { names: [...new Set(covering.map((a) => a.name))], mine: covering.some((a) => a.mine) };
  };

  const alerts: WaiterAlert[] = [];
  const cards: WaiterTableCard[] = tables.map((table) => {
    const session = table.sessions[0];
    if (!session) {
      return {
        id: table.id,
        number: table.number,
        name: table.name,
        capacity: table.capacity,
        status: "FREE",
        sessionId: null,
        activeOrderCount: 0,
        pendingOrderCount: 0,
        readyOrderCount: 0,
        billTotalMinor: 0,
        lastActivityAt: null,
        openCallCount: 0,
        billRequested: null,
        pin: null,
        section: sectionOf(table.number),
      };
    }
    const orderStatuses = session.orders.map((o) => o.status);
    const lastActivity = [
      session.lastActivityAt,
      ...session.orders.map((o) => o.updatedAt),
      ...session.serviceRequests.map((r) => r.createdAt),
    ].reduce((a, b) => (b > a ? b : a));

    for (const o of session.orders) {
      if (o.status === "PENDING") {
        alerts.push({
          id: `order-${o.id}`,
          kind: "NEW_ORDER",
          tableId: table.id,
          tableNumber: table.number,
          createdAt: o.createdAt.toISOString(),
          title: `Nova narudžba #${o.orderNumber}`,
          detail: `${o._count.items} ${o._count.items === 1 ? "stavka" : "stavki"}`,
          orderId: o.id,
        });
      } else if (o.status === "READY") {
        alerts.push({
          id: `ready-${o.id}`,
          kind: "READY",
          tableId: table.id,
          tableNumber: table.number,
          createdAt: (o.readyAt ?? o.updatedAt).toISOString(),
          title: `Narudžba #${o.orderNumber} je spremna`,
          detail: "Odnesite narudžbu do stola",
          orderId: o.id,
        });
      }
    }
    const billRequest = session.serviceRequests.find((r) => r.type === "BILL");
    for (const r of session.serviceRequests) {
      alerts.push({
        id: `req-${r.id}`,
        kind: r.type === "BILL" ? "BILL" : "CALL_WAITER",
        tableId: table.id,
        tableNumber: table.number,
        createdAt: r.createdAt.toISOString(),
        title: r.type === "BILL" ? "Gost traži račun" : "Gost poziva konobara",
        detail:
          r.type === "BILL"
            ? r.paymentMethod === "CARD"
              ? "Plaćanje karticom"
              : "Plaćanje gotovinom"
            : [r.reason ? SERVICE_REASON_LABEL[r.reason] : null, r.note].filter(Boolean).join(": ") || null,
        requestId: r.id,
      });
    }

    return {
      id: table.id,
      number: table.number,
      name: table.name,
      capacity: table.capacity,
      status: deriveTableStatus({
        hasOpenSession: true,
        orderStatuses,
        openRequestTypes: session.serviceRequests.map((r) => r.type),
      }),
      sessionId: session.id,
      activeOrderCount: session.orders.filter((o) => !TERMINAL_ORDER_STATUSES.includes(o.status)).length,
      pendingOrderCount: orderStatuses.filter((s) => s === "PENDING").length,
      readyOrderCount: orderStatuses.filter((s) => s === "READY").length,
      billTotalMinor: calculateBillTotal(session.orders),
      lastActivityAt: lastActivity.toISOString(),
      openCallCount: session.serviceRequests.filter((r) => r.type === "CALL_WAITER").length,
      billRequested: billRequest ? { method: billRequest.paymentMethod } : null,
      pin: session.pin,
      section: sectionOf(table.number),
    };
  });

  // A waiter with a section in the current shift sees only their own tables (and their
  // requests). Managers, and waiters without a section right now, see every table.
  const onlyMine = ctx.role === "WAITER" && cards.some((c) => c.section.mine);
  const visibleCards = onlyMine ? cards.filter((c) => c.section.mine) : cards;
  const visibleIds = new Set(visibleCards.map((c) => c.id));
  const visibleAlerts = onlyMine ? alerts.filter((a) => visibleIds.has(a.tableId)) : alerts;

  const allOrders = tables.filter((t) => visibleIds.has(t.id)).flatMap((t) => t.sessions[0]?.orders ?? []);
  const priority: Record<WaiterAlert["kind"], number> = { BILL: 0, NEW_ORDER: 1, READY: 2, CALL_WAITER: 3 };
  visibleAlerts.sort((a, b) => a.createdAt.localeCompare(b.createdAt) || priority[a.kind] - priority[b.kind]);

  const myTableNumbers = cards.filter((c) => c.section.mine).map((c) => c.number);
  return {
    tables: visibleCards,
    alerts: visibleAlerts,
    shift: {
      /** Whether the restaurant has any shifts set up. */
      configured: sections.configured,
      /** True when the list is limited to the caller's own section. */
      onlyMine,
      /** Shifts on right now, e.g. "Jutarnja (07:00–15:00)". */
      names: sections.shiftNames,
      /** The caller's own tables this shift, e.g. "1–5, 9"; null when they have no section. */
      myTables: myTableNumbers.length > 0 ? describeTableNumbers(myTableNumbers) : null,
    },
    counters: {
      freeTables: visibleCards.filter((c) => c.status === "FREE").length,
      occupiedTables: visibleCards.filter((c) => c.status !== "FREE").length,
      pendingOrders: allOrders.filter((o) => o.status === "PENDING").length,
      inPreparationOrders: allOrders.filter((o) => o.status === "ACCEPTED" || o.status === "IN_PREPARATION").length,
      readyOrders: allOrders.filter((o) => o.status === "READY").length,
      callRequests: visibleAlerts.filter((a) => a.kind === "CALL_WAITER").length,
      billRequests: visibleAlerts.filter((a) => a.kind === "BILL").length,
      completedToday,
    },
    statusMeta: TABLE_STATUS_META,
  };
}

/** Full detail of one table (current visit + last closed visits). */
export async function getTableDetail(ctx: StaffContext, tableId: string) {
  const table = await db.table.findFirst({
    where: { id: tableId, restaurantId: ctx.restaurantId },
    include: {
      sessions: {
        orderBy: { openedAt: "desc" },
        take: 4,
        include: {
          orders: {
            orderBy: { createdAt: "desc" },
            include: { items: { orderBy: { createdAt: "asc" } } },
          },
          serviceRequests: { where: { status: "OPEN" }, orderBy: { createdAt: "asc" } },
          bill: { include: { payment: true } },
          _count: { select: { customerSessions: { where: { revokedAt: null } } } },
        },
      },
    },
  });
  if (!table) throw notFound("Sto");
  const [current, ...previous] = table.sessions;
  const open = current?.status === "OPEN" ? current : null;

  return {
    table: { id: table.id, number: table.number, name: table.name, capacity: table.capacity },
    session: open
      ? {
          id: open.id,
          openedAt: open.openedAt,
          pin: open.pin,
          pinExpiresAt: open.pinExpiresAt,
          devices: open._count.customerSessions,
          orders: open.orders,
          requests: open.serviceRequests,
          bill: open.bill
            ? {
                id: open.bill.id,
                status: open.bill.status,
                requestedPaymentMethod: open.bill.requestedPaymentMethod,
                totalMinor: calculateBillTotal(open.orders),
              }
            : null,
        }
      : null,
    history: (open ? previous : table.sessions).slice(0, 3).map((s) => ({
      id: s.id,
      openedAt: s.openedAt,
      closedAt: s.closedAt,
      orderCount: s.orders.length,
      totalMinor: s.bill?.status === "PAID" ? s.bill.totalMinor : calculateBillTotal(s.orders),
      paymentMethod: s.bill?.payment?.method ?? null,
    })),
  };
}

/** Waiter opens a table visit manually (required when the restaurant uses waiter-open mode). */
export async function openTable(ctx: StaffContext, tableId: string) {
  const table = await db.table.findFirst({ where: { id: tableId, restaurantId: ctx.restaurantId } });
  if (!table) throw notFound("Sto");
  if (!table.active) throw new AppError("CONFLICT", "Sto nije aktivan.");
  const settings = await getSettingsOrThrow(ctx.restaurantId);
  const result = await db.$transaction((tx) =>
    openTableSession(tx, {
      restaurantId: ctx.restaurantId,
      tableId,
      openedByUserId: ctx.userId,
      withPin: settings.requireTablePin,
    }),
  );
  return { sessionId: result.session.id, created: result.created, pin: result.session.pin };
}

/** Issue a fresh PIN for the open visit (e.g. new guests join the table). */
export async function regeneratePin(ctx: StaffContext, tableSessionId: string) {
  const session = await db.tableSession.findFirst({
    where: { id: tableSessionId, restaurantId: ctx.restaurantId, status: "OPEN" },
  });
  if (!session) throw notFound("Posjeta");
  const pin = generatePin();
  await db.tableSession.update({
    where: { id: session.id },
    data: { pin, pinExpiresAt: new Date(Date.now() + 30 * 60_000) },
  });
  await audit({
    restaurantId: ctx.restaurantId,
    actorUserId: ctx.userId,
    action: "table.pin_regenerated",
    entityType: "TableSession",
    entityId: session.id,
  });
  return { pin };
}
