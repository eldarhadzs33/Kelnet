import { describe, expect, it } from "vitest";
import {
  assertItemTransition,
  assertOrderTransition,
  canTransitionOrder,
  deriveOrderStatus,
  priceOrderLines,
  resolveStation,
  routeItems,
  type PricedProduct,
} from "@/features/orders/domain";
import type { OrderItemStatus } from "@/generated/prisma/enums";
import { AppError } from "@/lib/errors";

const codeOf = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return e instanceof AppError ? e.code : "UNKNOWN";
  }
  return "NONE";
};

describe("order status transitions", () => {
  it("allows the documented flow", () => {
    expect(canTransitionOrder("PENDING", "ACCEPTED")).toBe(true);
    expect(canTransitionOrder("PENDING", "REJECTED")).toBe(true);
    expect(canTransitionOrder("ACCEPTED", "IN_PREPARATION")).toBe(true);
    expect(canTransitionOrder("READY", "DELIVERED")).toBe(true);
    expect(canTransitionOrder("READY", "CANCELLED")).toBe(true);
  });
  it("blocks going backwards or leaving a terminal status", () => {
    expect(canTransitionOrder("DELIVERED", "CANCELLED")).toBe(false);
    expect(canTransitionOrder("REJECTED", "ACCEPTED")).toBe(false);
    expect(codeOf(() => assertOrderTransition("READY", "PENDING"))).toBe("INVALID_TRANSITION");
    expect(codeOf(() => assertOrderTransition("PENDING", "DELIVERED"))).toBe("INVALID_TRANSITION");
  });
  it("treats a repeated status as a no-op", () => {
    expect(codeOf(() => assertOrderTransition("READY", "READY"))).toBe("NONE");
    expect(codeOf(() => assertItemTransition("READY", "READY"))).toBe("NONE");
  });
  it("lets items skip IN_PROGRESS but never go back", () => {
    expect(codeOf(() => assertItemTransition("QUEUED", "READY"))).toBe("NONE");
    expect(codeOf(() => assertItemTransition("READY", "IN_PROGRESS"))).toBe("INVALID_TRANSITION");
    expect(codeOf(() => assertItemTransition("PENDING", "READY"))).toBe("INVALID_TRANSITION");
  });
});

describe("deriveOrderStatus (kitchen and bar progress independently)", () => {
  const d = (...s: OrderItemStatus[]) => deriveOrderStatus(s.map((status) => ({ status })));
  it.each([
    [["QUEUED", "QUEUED"], "ACCEPTED"],
    [["IN_PROGRESS", "QUEUED"], "IN_PREPARATION"],
    [["READY", "QUEUED"], "IN_PREPARATION"],
    [["READY", "READY"], "READY"],
    [["READY", "CANCELLED"], "READY"],
    [["DELIVERED", "READY"], "READY"],
    [["DELIVERED", "DELIVERED"], "DELIVERED"],
    [["CANCELLED"], "CANCELLED"],
    [[], "CANCELLED"],
  ] as [OrderItemStatus[], string][])("%j → %s", (items, expected) => {
    expect(d(...items)).toBe(expected);
  });
});

describe("station routing", () => {
  it("routes to kitchen and bar only when their module is enabled", () => {
    expect(resolveStation("KITCHEN", { kitchen: true, bar: true })).toBe("KITCHEN");
    expect(resolveStation("BAR", { kitchen: true, bar: true })).toBe("BAR");
    expect(resolveStation("KITCHEN", { kitchen: false, bar: true })).toBe("WAITER");
    expect(resolveStation("BAR", { kitchen: true, bar: false })).toBe("WAITER");
    expect(resolveStation("WAITER", { kitchen: true, bar: true })).toBe("WAITER");
  });
  it("groups a mixed order per station", () => {
    const items = [
      { id: "burger", productStation: "KITCHEN" as const },
      { id: "espresso", productStation: "BAR" as const },
      { id: "fries", productStation: "KITCHEN" as const },
    ];
    const full = routeItems(items, { kitchen: true, bar: true });
    expect(full.get("KITCHEN")?.map((i) => i.id)).toEqual(["burger", "fries"]);
    expect(full.get("BAR")?.map((i) => i.id)).toEqual(["espresso"]);
    const waiterOnly = routeItems(items, { kitchen: false, bar: false });
    expect([...waiterOnly.keys()]).toEqual(["WAITER"]);
    expect(waiterOnly.get("WAITER")).toHaveLength(3);
  });
});

describe("priceOrderLines", () => {
  const product = (over: Partial<PricedProduct> = {}): PricedProduct => ({
    id: "p-espresso",
    name: "Espresso",
    priceMinor: 250,
    station: "BAR",
    available: true,
    archivedAt: null,
    categoryActive: true,
    ...over,
  });
  const catalog = new Map<string, PricedProduct>([
    ["p-espresso", product()],
    ["p-burger", product({ id: "p-burger", name: "Cheeseburger", priceMinor: 1150, station: "KITCHEN" })],
    ["p-off", product({ id: "p-off", name: "Salep", available: false })],
    ["p-old", product({ id: "p-old", name: "Stari kolač", archivedAt: new Date() })],
    ["p-hidden", product({ id: "p-hidden", name: "Skriveno", categoryActive: false })],
  ]);
  const limits = { maxItemQuantity: 10, maxOrderValueMinor: 20_000 };

  it("prices lines from the catalog, never from the client", () => {
    const r = priceOrderLines(
      [
        { productId: "p-espresso", quantity: 2 },
        { productId: "p-burger", quantity: 1, note: "Bez luka" },
      ],
      catalog,
      limits,
    );
    expect(r.totalMinor).toBe(2 * 250 + 1150);
    expect(r.lines[0]).toMatchObject({ productName: "Espresso", unitPriceMinor: 250, lineTotalMinor: 500 });
    expect(r.lines[1]).toMatchObject({ note: "Bez luka", productStation: "KITCHEN" });
  });
  it("merges identical products only when their notes match", () => {
    const r = priceOrderLines(
      [
        { productId: "p-espresso", quantity: 1 },
        { productId: "p-espresso", quantity: 2, note: "  " },
        { productId: "p-espresso", quantity: 1, note: "Bez šećera" },
      ],
      catalog,
      limits,
    );
    expect(r.lines).toHaveLength(2);
    expect(r.lines[0]).toMatchObject({ quantity: 3, note: null, lineTotalMinor: 750 });
    expect(r.lines[1]).toMatchObject({ quantity: 1, note: "Bez šećera" });
  });
  it.each([
    ["an empty cart", [], "VALIDATION"],
    ["an unknown product", [{ productId: "nope", quantity: 1 }], "PRODUCT_UNAVAILABLE"],
    ["an unavailable product", [{ productId: "p-off", quantity: 1 }], "PRODUCT_UNAVAILABLE"],
    ["an archived product", [{ productId: "p-old", quantity: 1 }], "PRODUCT_UNAVAILABLE"],
    ["a product in a hidden category", [{ productId: "p-hidden", quantity: 1 }], "PRODUCT_UNAVAILABLE"],
    ["zero quantity", [{ productId: "p-espresso", quantity: 0 }], "VALIDATION"],
    ["a fractional quantity", [{ productId: "p-espresso", quantity: 1.5 }], "VALIDATION"],
    [
      "too many of one product across lines",
      [
        { productId: "p-espresso", quantity: 6 },
        { productId: "p-espresso", quantity: 5, note: "x" },
      ],
      "LIMIT_EXCEEDED",
    ],
    [
      "more than 50 lines",
      Array.from({ length: 51 }, (_, i) => ({ productId: "p-espresso", quantity: 1, note: `n${i}` })),
      "LIMIT_EXCEEDED",
    ],
  ])("rejects %s", (_label, lines, code) => {
    expect(codeOf(() => priceOrderLines(lines, catalog, limits))).toBe(code);
  });
  it("rejects an order above the restaurant's value limit", () => {
    const strict = { maxItemQuantity: 99, maxOrderValueMinor: 1000 };
    expect(codeOf(() => priceOrderLines([{ productId: "p-burger", quantity: 1 }], catalog, strict))).toBe(
      "LIMIT_EXCEEDED",
    );
    expect(codeOf(() => priceOrderLines([{ productId: "p-espresso", quantity: 4 }], catalog, strict))).toBe("NONE");
  });
});
