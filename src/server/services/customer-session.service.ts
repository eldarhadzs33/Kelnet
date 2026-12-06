import "server-only";
import { db, type Tx } from "@/server/db";
import { AppError, isUniqueViolation } from "@/lib/errors";
import { rateLimit } from "@/server/rate-limit";
import {
  customerSessionExpiry,
  customerSessionState,
  type CustomerSessionState,
} from "@/features/tables/customer-session";
import { calculateBillTotal } from "@/features/billing/domain";
import { generatePin } from "@/features/tables/domain";
import { getEnabledModules, randomToken, sha256 } from "./tenant";

/** Authorised customer device (resolved from the httpOnly cookie). */
export interface CustomerContext {
  customerSessionId: string;
  restaurantId: string;
  tableSessionId: string;
  table: { id: string; number: number; name: string };
}

export type JoinResult =
  | { status: "JOINED"; token: string; expiresAt: Date; tableSessionId: string }
  | { status: "PIN_REQUIRED"; tableNumber: number }
  | { status: "WAITING_FOR_WAITER"; tableNumber: number }
  | { status: "ORDERING_DISABLED"; tableNumber: number };

/**
 * Open a new visit for a table (or return the already open one).
 * Uniqueness of `activeTableKey` guarantees at most one open visit per table even under races.
 */
export async function openTableSession(
  tx: Tx,
  input: { restaurantId: string; tableId: string; openedByUserId?: string | null; withPin: boolean },
) {
  const existing = await tx.tableSession.findUnique({ where: { activeTableKey: input.tableId } });
  if (existing) return { session: existing, created: false };
  const session = await tx.tableSession.create({
    data: {
      restaurantId: input.restaurantId,
      tableId: input.tableId,
      status: "OPEN",
      activeTableKey: input.tableId,
      openedByUserId: input.openedByUserId ?? null,
      pin: input.withPin ? generatePin() : null,
      pinExpiresAt: input.withPin ? new Date(Date.now() + 30 * 60_000) : null,
      bill: { create: { status: "OPEN" } },
    },
  });
  return { session, created: true };
}

async function openOrGetSession(restaurantId: string, tableId: string, withPin: boolean) {
  try {
    return await db.$transaction((tx) => openTableSession(tx, { restaurantId, tableId, withPin }));
  } catch (error) {
    // Another device opened the visit at the same moment – use theirs.
    if (isUniqueViolation(error)) {
      const session = await db.tableSession.findUnique({ where: { activeTableKey: tableId } });
      if (session) return { session, created: false };
    }
    throw error;
  }
}

/**
 * Customer scanned a table QR code. Validates the secret token, applies the restaurant's access
 * policy (self-open / waiter-open / PIN) and issues an expiring device session.
 */
export async function joinTable(input: {
  slug: string;
  qrToken: string;
  pin?: string;
  ip: string;
  userAgent?: string | null;
}): Promise<JoinResult> {
  rateLimit(`join:${input.ip}`, 30, 60_000);

  const table = await db.table.findUnique({
    where: { qrToken: input.qrToken },
    include: { restaurant: { include: { settings: true } } },
  });
  if (
    !table ||
    !table.active ||
    table.restaurant.slug !== input.slug ||
    table.restaurant.status !== "ACTIVE" ||
    !table.restaurant.settings
  ) {
    throw new AppError("NOT_FOUND", "QR kod nije važeći ili sto više nije aktivan.");
  }
  const settings = table.restaurant.settings;
  const modules = await getEnabledModules(table.restaurantId);
  if (!settings.orderingEnabled || !modules.has("CORE_ORDERING")) {
    return { status: "ORDERING_DISABLED", tableNumber: table.number };
  }

  let session = await db.tableSession.findUnique({ where: { activeTableKey: table.id } });
  if (!session) {
    if (settings.requireWaiterOpen) return { status: "WAITING_FOR_WAITER", tableNumber: table.number };
    session = (await openOrGetSession(table.restaurantId, table.id, settings.requireTablePin)).session;
  }

  if (settings.requireTablePin) {
    if (!input.pin) return { status: "PIN_REQUIRED", tableNumber: table.number };
    rateLimit(`pin:${table.id}:${input.ip}`, 5, 10 * 60_000, "Previše pokušaja. Pozovite konobara.");
    const pinValid =
      session.pin !== null && session.pin === input.pin && (!session.pinExpiresAt || session.pinExpiresAt > new Date());
    if (!pinValid) throw new AppError("FORBIDDEN", "PIN nije ispravan ili je istekao. Pitajte konobara.");
  }

  const token = randomToken(32);
  const expiresAt = customerSessionExpiry(settings.customerSessionTtlMinutes);
  await db.customerSession.create({
    data: {
      restaurantId: table.restaurantId,
      tableSessionId: session.id,
      tokenHash: sha256(token),
      expiresAt,
      userAgent: input.userAgent?.slice(0, 250) ?? null,
    },
  });
  await db.tableSession.update({ where: { id: session.id }, data: { lastActivityAt: new Date() } });
  return { status: "JOINED", token, expiresAt, tableSessionId: session.id };
}

async function findSession(slug: string, token: string | undefined) {
  if (!token || token.length > 100) return null;
  const session = await db.customerSession.findUnique({
    where: { tokenHash: sha256(token) },
    include: {
      tableSession: { include: { table: true } },
      restaurant: { select: { slug: true, status: true } },
    },
  });
  if (!session || session.restaurant.slug !== slug) return null;
  return session;
}

/** Resolve the customer from their cookie token; throws if the session is not valid. */
export async function requireCustomer(slug: string, token: string | undefined): Promise<CustomerContext> {
  const session = await findSession(slug, token);
  if (!session) {
    throw new AppError("SESSION_EXPIRED", "Skenirajte QR kod na stolu da biste naručili.");
  }
  if (session.restaurant.status !== "ACTIVE") {
    throw new AppError("ORDERING_DISABLED", "Objekat trenutno ne prima narudžbe.");
  }
  const state = customerSessionState(session);
  if (state !== "VALID") {
    throw new AppError(
      "SESSION_EXPIRED",
      state === "VISIT_CLOSED" || state === "REVOKED"
        ? "Ova posjeta je zatvorena. Skenirajte QR kod ponovo za novu narudžbu."
        : "Vaša sesija je istekla. Skenirajte QR kod ponovo.",
    );
  }
  if (Date.now() - session.lastSeenAt.getTime() > 60_000) {
    await db.customerSession.update({ where: { id: session.id }, data: { lastSeenAt: new Date() } });
  }
  return {
    customerSessionId: session.id,
    restaurantId: session.restaurantId,
    tableSessionId: session.tableSessionId,
    table: {
      id: session.tableSession.table.id,
      number: session.tableSession.table.number,
      name: session.tableSession.table.name,
    },
  };
}

export interface CustomerState {
  state: CustomerSessionState | "NONE";
  table: { number: number; name: string } | null;
  orders: {
    id: string;
    orderNumber: number;
    status: string;
    totalMinor: number;
    note: string | null;
    rejectionReason: string | null;
    cancellationReason: string | null;
    createdAt: Date;
    acceptedAt: Date | null;
    readyAt: Date | null;
    deliveredAt: Date | null;
    items: {
      id: string;
      productName: string;
      quantity: number;
      lineTotalMinor: number;
      note: string | null;
      status: string;
    }[];
  }[];
  bill: { status: string; totalMinor: number; requestedPaymentMethod: string | null } | null;
  openRequests: { type: string; reason: string | null; createdAt: Date }[];
}

/** Live state for the customer's order-tracking screen (polled). */
export async function getCustomerState(slug: string, token: string | undefined): Promise<CustomerState> {
  const session = await findSession(slug, token);
  if (!session) return { state: "NONE", table: null, orders: [], bill: null, openRequests: [] };

  const state = customerSessionState(session);
  const tableSessionId = session.tableSessionId;
  const [orders, bill, openRequests] = await Promise.all([
    db.order.findMany({
      where: { tableSessionId, restaurantId: session.restaurantId },
      orderBy: { createdAt: "desc" },
      include: { items: { orderBy: { createdAt: "asc" } } },
    }),
    db.bill.findUnique({ where: { tableSessionId } }),
    db.serviceRequest.findMany({
      where: { tableSessionId, restaurantId: session.restaurantId, status: "OPEN" },
      select: { type: true, reason: true, createdAt: true },
    }),
  ]);

  return {
    state,
    table: { number: session.tableSession.table.number, name: session.tableSession.table.name },
    orders: orders.map((o) => ({
      id: o.id,
      orderNumber: o.orderNumber,
      status: o.status,
      totalMinor: o.totalMinor,
      note: o.note,
      rejectionReason: o.rejectionReason,
      cancellationReason: o.cancellationReason,
      createdAt: o.createdAt,
      acceptedAt: o.acceptedAt,
      readyAt: o.readyAt,
      deliveredAt: o.deliveredAt,
      items: o.items.map((i) => ({
        id: i.id,
        productName: i.productName,
        quantity: i.quantity,
        lineTotalMinor: i.lineTotalMinor,
        note: i.note,
        status: i.status,
      })),
    })),
    bill: bill
      ? {
          status: bill.status,
          totalMinor: bill.status === "PAID" ? bill.totalMinor : calculateBillTotal(orders),
          requestedPaymentMethod: bill.requestedPaymentMethod,
        }
      : null,
    openRequests,
  };
}
