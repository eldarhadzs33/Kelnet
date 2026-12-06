import { describe, expect, it } from "vitest";
import { slugify } from "@/lib/slug";
import { readableOn, safeHex } from "@/lib/color";
import { auditActionLabel } from "@/lib/labels";
import { daysLabel, expiryText } from "@/components/admin/format";
import { submitOrderSchema } from "@/features/orders/schemas";
import { createRestaurantSchema, slugSchema } from "@/features/restaurants/schemas";

describe("slugify", () => {
  it("turns Bosnian names into URL slugs", () => {
    expect(slugify("Café Central")).toBe("cafe-central");
    expect(slugify("Ćevabdžinica Željo & Đulistan")).toBe("cevabdzinica-zeljo-djulistan");
    expect(slugify("  --Bistro   Most--  ")).toBe("bistro-most");
  });
  it("respects the maximum length without a trailing dash", () => {
    expect(slugify("aaaa bbbb", 5)).toBe("aaaa");
  });
});

describe("brand colours", () => {
  it("chooses readable text on a brand colour", () => {
    expect(readableOn("#047857")).toBe("#ffffff");
    expect(readableOn("#fde68a")).toBe("#1b201e");
    expect(readableOn("not-a-colour")).toBe("#ffffff");
  });
  it("falls back to the default brand colour for invalid values", () => {
    expect(safeHex("#7c3aed")).toBe("#7c3aed");
    expect(safeHex("red")).toBe("#047857");
    expect(safeHex(null)).toBe("#047857");
  });
});

describe("Bosnian wording", () => {
  it("declines 'dan' correctly", () => {
    expect(daysLabel(1)).toBe("1 dan");
    expect(daysLabel(2)).toBe("2 dana");
    expect(daysLabel(11)).toBe("11 dana");
    expect(daysLabel(21)).toBe("21 dan");
    expect(daysLabel(-3)).toBe("3 dana");
  });
  it("describes subscription expiry", () => {
    const now = new Date("2026-12-05T12:00:00Z");
    expect(expiryText("2026-12-15T12:00:00Z", now)).toBe("ističe za 10 dana");
    expect(expiryText("2026-12-05T18:00:00Z", now)).toBe("ističe za 1 dan");
    expect(expiryText("2026-11-21T12:00:00Z", now)).toBe("isteklo prije 14 dana");
  });
  it("labels audit actions and falls back to the raw code", () => {
    expect(auditActionLabel("bill.paid")).toBe("Račun naplaćen");
    expect(auditActionLabel("something.new")).toBe("something.new");
  });
});

describe("request validation", () => {
  const item = { productId: "5d3c2a4e-8f1b-4c7d-9e2a-1b3c4d5e6f70", quantity: 2 };
  it("requires a UUID idempotency key and sane quantities", () => {
    expect(
      submitOrderSchema.safeParse({ idempotencyKey: "5d3c2a4e-8f1b-4c7d-9e2a-1b3c4d5e6f70", items: [item] }).success,
    ).toBe(true);
    expect(submitOrderSchema.safeParse({ idempotencyKey: "abc", items: [item] }).success).toBe(false);
    expect(
      submitOrderSchema.safeParse({ idempotencyKey: item.productId, items: [{ ...item, quantity: 0 }] }).success,
    ).toBe(false);
    expect(submitOrderSchema.safeParse({ idempotencyKey: item.productId, items: [] }).success).toBe(false);
  });
  it("ignores client-sent prices (not part of the schema)", () => {
    const parsed = submitOrderSchema.parse({ idempotencyKey: item.productId, items: [{ ...item, priceMinor: 1 }] });
    expect(parsed.items[0]).not.toHaveProperty("priceMinor");
  });
  it("validates restaurant slugs", () => {
    expect(slugSchema.safeParse("cafe-central").success).toBe(true);
    expect(slugSchema.safeParse("Café Central").success).toBe(false);
    expect(slugSchema.safeParse("ab").success).toBe(false);
    expect(slugSchema.safeParse("-bad-").success).toBe(false);
  });
  it("requires a strong-enough manager password when registering a restaurant", () => {
    const base = {
      name: "Test",
      slug: "test-objekat",
      monthlyPriceMinor: 4900,
      trialDays: 14,
      manager: { name: "Test Menadžer", email: "m@test.ba", password: "kratka" },
    };
    expect(createRestaurantSchema.safeParse(base).success).toBe(false);
    expect(
      createRestaurantSchema.safeParse({ ...base, manager: { ...base.manager, password: "dovoljnoduga" } }).success,
    ).toBe(true);
  });
});
