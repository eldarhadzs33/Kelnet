import { describe, expect, it } from "vitest";
import { formatKmAxis, formatMoney, minorToInput, parseMoneyInput, sumMinor } from "@/lib/money";

describe("formatMoney", () => {
  it("formats minor units as Bosnian KM", () => {
    expect(formatMoney(1250)).toBe("12,50 KM");
    expect(formatMoney(5)).toBe("0,05 KM");
    expect(formatMoney(0)).toBe("0,00 KM");
  });
  it("groups thousands with a dot", () => {
    expect(formatMoney(123_456_789)).toBe("1.234.567,89 KM");
  });
  it("keeps the sign of negative amounts", () => {
    expect(formatMoney(-50)).toBe("-0,50 KM");
  });
  it("rejects non-integer amounts instead of rounding silently", () => {
    expect(() => formatMoney(12.5)).toThrow();
  });
});

describe("parseMoneyInput", () => {
  it.each([
    ["12,50", 1250],
    ["12.50", 1250],
    ["12,5", 1250],
    ["12", 1200],
    [" 3,20 KM ", 320],
    ["0,05", 5],
  ])("parses %j as %i", (input, expected) => {
    expect(parseMoneyInput(input)).toBe(expected);
  });
  it.each(["", "abc", "12,505", "-5", "1,2,3", "12.345,00"])("rejects %j", (input) => {
    expect(parseMoneyInput(input)).toBeNull();
  });
});

describe("money helpers", () => {
  it("minorToInput produces an editable value without grouping", () => {
    expect(minorToInput(123_456)).toBe("1234,56");
    expect(parseMoneyInput(minorToInput(4900))).toBe(4900);
  });
  it("sumMinor adds integer amounts and rejects floats", () => {
    expect(sumMinor([100, 250, 5])).toBe(355);
    expect(() => sumMinor([100, 0.1])).toThrow();
  });
  it("formatKmAxis rounds to whole KM with grouping", () => {
    expect(formatKmAxis(45_000)).toBe("450");
    expect(formatKmAxis(1_234_500)).toBe("12.345");
  });
});
