import { describe, expect, it } from "vitest";
import { assertCanConfirmPayment, calculateBillTotal } from "@/features/billing/domain";
import type { OrderStatus } from "@/generated/prisma/enums";
import { AppError } from "@/lib/errors";

const code = (fn: () => void) => {
  try {
    fn();
    return "OK";
  } catch (e) {
    return e instanceof AppError ? e.code : "UNKNOWN";
  }
};
const orders = (...s: OrderStatus[]) => s.map((status) => ({ status, totalMinor: 1000 }));

describe("calculateBillTotal", () => {
  it("counts approved orders only", () => {
    const total = calculateBillTotal([
      { status: "DELIVERED", totalMinor: 1250 },
      { status: "READY", totalMinor: 300 },
      { status: "PENDING", totalMinor: 999 },
      { status: "REJECTED", totalMinor: 500 },
      { status: "CANCELLED", totalMinor: 700 },
    ]);
    expect(total).toBe(1550);
  });
  it("is zero for an empty visit", () => {
    expect(calculateBillTotal([])).toBe(0);
  });
  it("refuses corrupt (non-integer) totals", () => {
    expect(() => calculateBillTotal([{ status: "DELIVERED", totalMinor: 10.5 }])).toThrow();
  });
});

describe("assertCanConfirmPayment", () => {
  it("allows payment when every approved order is delivered", () => {
    expect(
      code(() =>
        assertCanConfirmPayment({ status: "PAYMENT_REQUESTED" }, orders("DELIVERED", "REJECTED", "CANCELLED")),
      ),
    ).toBe("OK");
  });
  it("never confirms a bill twice", () => {
    expect(code(() => assertCanConfirmPayment({ status: "PAID" }, orders("DELIVERED")))).toBe("ALREADY_PAID");
  });
  it("blocks while orders wait for approval or delivery", () => {
    expect(code(() => assertCanConfirmPayment({ status: "OPEN" }, orders("DELIVERED", "PENDING")))).toBe("OPEN_ORDERS");
    expect(code(() => assertCanConfirmPayment({ status: "OPEN" }, orders("IN_PREPARATION")))).toBe("OPEN_ORDERS");
    expect(code(() => assertCanConfirmPayment({ status: "OPEN" }, orders("READY")))).toBe("OPEN_ORDERS");
  });
  it("rejects a cancelled bill", () => {
    expect(code(() => assertCanConfirmPayment({ status: "CANCELLED" }, orders("DELIVERED")))).toBe("CONFLICT");
  });
});
