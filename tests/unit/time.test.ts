import { describe, expect, it } from "vitest";
import {
  businessDayKey,
  businessDayStart,
  formatDate,
  formatDateTime,
  formatElapsed,
  formatLongDate,
  formatTime,
  startOfBusinessDay,
  startOfBusinessWeek,
} from "@/lib/time";

describe("Europe/Sarajevo formatting", () => {
  it("uses 24h time in winter (UTC+1) and summer (UTC+2)", () => {
    expect(formatTime("2026-12-05T13:05:00Z")).toBe("14:05");
    expect(formatTime("2026-07-01T12:00:00Z")).toBe("14:00");
  });
  it("formats dates as DD.MM.YYYY in local time, not UTC", () => {
    expect(formatDate("2026-12-31T23:30:00Z")).toBe("01.01.2027");
    expect(formatDateTime("2026-12-05T08:07:00Z")).toBe("05.12.2026 09:07");
    expect(businessDayKey("2026-12-31T23:30:00Z")).toBe("2027-01-01");
  });
  it("names the weekday in Bosnian", () => {
    expect(formatLongDate("2026-12-05T10:00:00Z")).toBe("Subota, 05.12.2026");
  });
});

describe("business day boundaries", () => {
  it("starts the day at local midnight", () => {
    expect(startOfBusinessDay(new Date("2026-12-05T10:00:00Z")).toISOString()).toBe("2026-12-04T23:00:00.000Z");
    expect(businessDayStart("2026-07-01").toISOString()).toBe("2026-06-30T22:00:00.000Z");
  });
  it("handles the DST switch day", () => {
    // Clocks jump 02:00 → 03:00 on 29.03.2026; midnight is still UTC+1.
    expect(businessDayStart("2026-03-29").toISOString()).toBe("2026-03-28T23:00:00.000Z");
    expect(businessDayStart("2026-03-30").toISOString()).toBe("2026-03-29T22:00:00.000Z");
  });
  it("starts weeks on Monday", () => {
    expect(startOfBusinessWeek(new Date("2026-12-05T10:00:00Z")).toISOString()).toBe("2026-11-29T23:00:00.000Z");
  });
});

describe("formatElapsed", () => {
  const now = new Date("2026-12-05T12:00:00Z");
  const ago = (min: number) => new Date(now.getTime() - min * 60_000);
  it.each([
    [0.5, "upravo"],
    [4, "4 min"],
    [60, "1 h"],
    [72, "1 h 12 min"],
  ])("%d minutes → %s", (min, label) => {
    expect(formatElapsed(ago(min), now)).toBe(label);
  });
  it("never shows negative time for clock skew", () => {
    expect(formatElapsed(new Date(now.getTime() + 120_000), now)).toBe("upravo");
  });
});
