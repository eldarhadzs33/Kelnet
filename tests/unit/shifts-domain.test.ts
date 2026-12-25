import { describe, expect, it } from "vitest";
import {
  describeTableNumbers,
  formatRange,
  isOvernight,
  isShiftActiveAt,
  rangesOverlap,
  uncoveredTables,
} from "@/features/shifts/domain";
import { assignmentSchema, shiftSchema } from "@/features/shifts/schemas";

const day = { startTime: "07:00", endTime: "15:00" };
const night = { startTime: "22:00", endTime: "06:00" };

describe("isShiftActiveAt", () => {
  it("includes the start and excludes the end of a day shift", () => {
    expect(isShiftActiveAt(day, "06:59")).toBe(false);
    expect(isShiftActiveAt(day, "07:00")).toBe(true);
    expect(isShiftActiveAt(day, "14:59")).toBe(true);
    expect(isShiftActiveAt(day, "15:00")).toBe(false);
  });

  it("handles shifts that run past midnight", () => {
    expect(isOvernight(night)).toBe(true);
    expect(isOvernight(day)).toBe(false);
    expect(isShiftActiveAt(night, "21:59")).toBe(false);
    expect(isShiftActiveAt(night, "22:00")).toBe(true);
    expect(isShiftActiveAt(night, "00:00")).toBe(true);
    expect(isShiftActiveAt(night, "05:59")).toBe(true);
    expect(isShiftActiveAt(night, "06:00")).toBe(false);
  });

  it("treats a shift ending at midnight as ending at 24:00", () => {
    const evening = { startTime: "15:00", endTime: "00:00" };
    expect(isShiftActiveAt(evening, "23:59")).toBe(true);
    expect(isShiftActiveAt(evening, "00:00")).toBe(false);
  });
});

describe("table ranges", () => {
  it("detects overlaps, including touching ends", () => {
    expect(rangesOverlap({ tableFrom: 1, tableTo: 5 }, { tableFrom: 5, tableTo: 8 })).toBe(true);
    expect(rangesOverlap({ tableFrom: 1, tableTo: 5 }, { tableFrom: 6, tableTo: 8 })).toBe(false);
    expect(rangesOverlap({ tableFrom: 3, tableTo: 3 }, { tableFrom: 1, tableTo: 10 })).toBe(true);
  });

  it("formats and lists uncovered tables", () => {
    expect(formatRange({ tableFrom: 1, tableTo: 5 })).toBe("1–5");
    expect(formatRange({ tableFrom: 7, tableTo: 7 })).toBe("7");
    const tables = [1, 2, 3, 4, 5, 6, 7, 8, 10];
    expect(uncoveredTables(tables, [{ tableFrom: 1, tableTo: 5 }])).toEqual([6, 7, 8, 10]);
    expect(describeTableNumbers([10, 6, 7, 8, 1])).toBe("1, 6–8, 10");
    expect(describeTableNumbers([])).toBe("");
  });
});

describe("input validation", () => {
  it("rejects equal start and end, and invalid times", () => {
    expect(shiftSchema.safeParse({ name: "Jutarnja", startTime: "07:00", endTime: "15:00" }).success).toBe(true);
    expect(shiftSchema.safeParse({ name: "Noćna", startTime: "22:00", endTime: "06:00" }).success).toBe(true);
    expect(shiftSchema.safeParse({ name: "Ista", startTime: "07:00", endTime: "07:00" }).success).toBe(false);
    expect(shiftSchema.safeParse({ name: "Loše", startTime: "7:00", endTime: "25:00" }).success).toBe(false);
  });

  it("requires a valid, ordered table range", () => {
    const id = "00000000-0000-4000-8000-000000000000";
    expect(assignmentSchema.safeParse({ membershipId: id, tableFrom: 1, tableTo: 5 }).success).toBe(true);
    expect(assignmentSchema.safeParse({ membershipId: id, tableFrom: 6, tableTo: 5 }).success).toBe(false);
    expect(assignmentSchema.safeParse({ membershipId: id, tableFrom: 0, tableTo: 5 }).success).toBe(false);
  });
});
