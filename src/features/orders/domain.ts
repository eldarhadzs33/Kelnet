/**
 * Pure order domain logic (no I/O). Shared by services, UI and unit tests.
 */
import type { OrderItemStatus, OrderStatus, PreparationStation } from "@/generated/prisma/enums";
import { AppError } from "@/lib/errors";

// ─── Order status transitions ───────────────────────────────────────────────

/** Allowed order status transitions. Derived transitions (from item progress) are included. */
export const ORDER_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  PENDING: ["ACCEPTED", "REJECTED", "CANCELLED"],
  ACCEPTED: ["IN_PREPARATION", "READY", "CANCELLED"],
  IN_PREPARATION: ["READY", "CANCELLED"],
  READY: ["DELIVERED", "CANCELLED"],
  DELIVERED: [],
  REJECTED: [],
  CANCELLED: [],
};

export const TERMINAL_ORDER_STATUSES: readonly OrderStatus[] = ["DELIVERED", "REJECTED", "CANCELLED"];
/** Orders that are approved and count towards the bill. */
export const BILLABLE_ORDER_STATUSES: readonly OrderStatus[] = ["ACCEPTED", "IN_PREPARATION", "READY", "DELIVERED"];
/** Approved orders that are not yet delivered. */
export const ACTIVE_ORDER_STATUSES: readonly OrderStatus[] = ["ACCEPTED", "IN_PREPARATION", "READY"];

export function canTransitionOrder(from: OrderStatus, to: OrderStatus): boolean {
  return ORDER_TRANSITIONS[from].includes(to);
}

export function assertOrderTransition(from: OrderStatus, to: OrderStatus): void {
  if (from === to) return;
  if (!canTransitionOrder(from, to)) {
    throw new AppError("INVALID_TRANSITION", `Narudžbu nije moguće prebaciti iz statusa "${from}" u "${to}".`, {
      from,
      to,
    });
  }
}

// ─── Item status transitions ────────────────────────────────────────────────

export const ITEM_TRANSITIONS: Record<OrderItemStatus, readonly OrderItemStatus[]> = {
  PENDING: ["QUEUED", "CANCELLED"],
  QUEUED: ["IN_PROGRESS", "READY", "CANCELLED"],
  IN_PROGRESS: ["READY", "CANCELLED"],
  READY: ["DELIVERED", "CANCELLED"],
  DELIVERED: [],
  CANCELLED: [],
};

export function canTransitionItem(from: OrderItemStatus, to: OrderItemStatus): boolean {
  return ITEM_TRANSITIONS[from].includes(to);
}

export function assertItemTransition(from: OrderItemStatus, to: OrderItemStatus): void {
  if (from === to) return;
  if (!canTransitionItem(from, to)) {
    throw new AppError("INVALID_TRANSITION", "Stavku nije moguće prebaciti u traženi status.", {
      from,
      to,
    });
  }
}

// ─── Routing ────────────────────────────────────────────────────────────────

export interface StationModules {
  kitchen: boolean;
  bar: boolean;
}

/**
 * Decide which station prepares an item. Products assigned to a disabled preparation module
 * fall back to the waiter, so restaurants without kitchen/bar screens still work.
 */
export function resolveStation(productStation: PreparationStation, modules: StationModules): PreparationStation {
  if (productStation === "KITCHEN") return modules.kitchen ? "KITCHEN" : "WAITER";
  if (productStation === "BAR") return modules.bar ? "BAR" : "WAITER";
  return "WAITER";
}

/** Group item ids by the station that handles them. */
export function routeItems<T extends { productStation: PreparationStation }>(
  items: readonly T[],
  modules: StationModules,
): Map<PreparationStation, T[]> {
  const map = new Map<PreparationStation, T[]>();
  for (const item of items) {
    const station = resolveStation(item.productStation, modules);
    map.set(station, [...(map.get(station) ?? []), item]);
  }
  return map;
}

// ─── Derived order status ───────────────────────────────────────────────────

/**
 * Overall status of an approved order, derived from its items' preparation status.
 * - every (non-cancelled) item ready/delivered → READY
 * - some item started or already ready → IN_PREPARATION
 * - nothing started → ACCEPTED
 * Kitchen and bar progress independently; the order is only READY when *all* stations are done.
 */
export function deriveOrderStatus(items: readonly { status: OrderItemStatus }[]): OrderStatus {
  const active = items.filter((i) => i.status !== "CANCELLED");
  if (active.length === 0) return "CANCELLED";
  if (active.every((i) => i.status === "DELIVERED")) return "DELIVERED";
  if (active.every((i) => i.status === "READY" || i.status === "DELIVERED")) return "READY";
  if (active.some((i) => i.status === "IN_PROGRESS" || i.status === "READY")) return "IN_PREPARATION";
  return "ACCEPTED";
}

// ─── Pricing & validation ───────────────────────────────────────────────────

export interface CartLineInput {
  productId: string;
  quantity: number;
  note?: string | null;
}

export interface PricedProduct {
  id: string;
  name: string;
  priceMinor: number;
  station: PreparationStation;
  available: boolean;
  archivedAt: Date | null;
  categoryActive: boolean;
}

export interface OrderLimits {
  maxItemQuantity: number;
  maxOrderValueMinor: number;
}

export interface PricedLine {
  productId: string;
  productName: string;
  unitPriceMinor: number;
  quantity: number;
  lineTotalMinor: number;
  note: string | null;
  productStation: PreparationStation;
}

export function lineTotal(unitPriceMinor: number, quantity: number): number {
  if (!Number.isSafeInteger(unitPriceMinor) || !Number.isSafeInteger(quantity)) {
    throw new AppError("VALIDATION", "Neispravan iznos ili količina.");
  }
  return unitPriceMinor * quantity;
}

export function calculateOrderTotal(lines: readonly { unitPriceMinor: number; quantity: number }[]) {
  return lines.reduce((sum, l) => sum + lineTotal(l.unitPriceMinor, l.quantity), 0);
}

/**
 * Validate a cart against current menu data and price it on the server.
 * Client-supplied prices are never used. Identical products are merged into one line
 * only when their notes match.
 */
export function priceOrderLines(
  lines: readonly CartLineInput[],
  products: ReadonlyMap<string, PricedProduct>,
  limits: OrderLimits,
): { lines: PricedLine[]; totalMinor: number } {
  if (lines.length === 0) throw new AppError("VALIDATION", "Korpa je prazna.");
  if (lines.length > 50) throw new AppError("LIMIT_EXCEEDED", "Previše stavki u jednoj narudžbi.");

  const priced: PricedLine[] = [];
  const quantityPerProduct = new Map<string, number>();

  for (const line of lines) {
    if (!Number.isInteger(line.quantity) || line.quantity < 1) {
      throw new AppError("VALIDATION", "Količina mora biti najmanje 1.");
    }
    const product = products.get(line.productId);
    if (!product || product.archivedAt || !product.categoryActive) {
      throw new AppError("PRODUCT_UNAVAILABLE", "Jedan od proizvoda više nije u ponudi.", {
        productId: line.productId,
      });
    }
    if (!product.available) {
      throw new AppError("PRODUCT_UNAVAILABLE", `"${product.name}" trenutno nije dostupan.`, {
        productId: product.id,
      });
    }
    const totalQty = (quantityPerProduct.get(product.id) ?? 0) + line.quantity;
    if (totalQty > limits.maxItemQuantity) {
      throw new AppError(
        "LIMIT_EXCEEDED",
        `Najveća dozvoljena količina za "${product.name}" je ${limits.maxItemQuantity}.`,
      );
    }
    quantityPerProduct.set(product.id, totalQty);

    const note = line.note?.trim() || null;
    const existing = priced.find((p) => p.productId === product.id && p.note === note);
    if (existing) {
      existing.quantity += line.quantity;
      existing.lineTotalMinor = lineTotal(existing.unitPriceMinor, existing.quantity);
    } else {
      priced.push({
        productId: product.id,
        productName: product.name,
        unitPriceMinor: product.priceMinor,
        quantity: line.quantity,
        lineTotalMinor: lineTotal(product.priceMinor, line.quantity),
        note,
        productStation: product.station,
      });
    }
  }

  const totalMinor = calculateOrderTotal(priced);
  if (totalMinor > limits.maxOrderValueMinor) {
    throw new AppError(
      "LIMIT_EXCEEDED",
      "Vrijednost narudžbe prelazi dozvoljeni maksimum. Za veće narudžbe pozovite konobara.",
    );
  }
  return { lines: priced, totalMinor };
}
