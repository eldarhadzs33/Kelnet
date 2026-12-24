import { TZDate } from "@date-fns/tz";
import { addDays, differenceInMinutes, format, startOfDay, startOfWeek } from "date-fns";

/** All business reporting uses the restaurant's local time zone. */
export const BUSINESS_TZ = "Europe/Sarajevo";

/** 24-hour time of day, "00:00" to "23:59". */
export const TIME_24H = /^([01]\d|2[0-3]):[0-5]\d$/;

const toTz = (d: Date | string | number) => new TZDate(new Date(d), BUSINESS_TZ);

/** 24h time: "14:05" */
export const formatTime = (d: Date | string | number) => format(toTz(d), "HH:mm");
/** "05.12.2026" */
export const formatDate = (d: Date | string | number) => format(toTz(d), "dd.MM.yyyy");
/** "05.12.2026 14:05" */
export const formatDateTime = (d: Date | string | number) => format(toTz(d), "dd.MM.yyyy HH:mm");
/** "05.12." – compact chart labels */
export const formatDayShort = (d: Date | string | number) => format(toTz(d), "dd.MM.");

/** Minutes elapsed since a moment (never negative). */
export function minutesSince(d: Date | string | number, now: Date = new Date()): number {
  return Math.max(0, differenceInMinutes(now, new Date(d)));
}

/** Short Bosnian elapsed label: "upravo", "4 min", "1 h 12 min". */
export function formatElapsed(d: Date | string | number, now: Date = new Date()): string {
  const mins = minutesSince(d, now);
  if (mins < 1) return "upravo";
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

/** Start of the business day (00:00 Europe/Sarajevo) containing `d`, as a UTC Date. */
export function startOfBusinessDay(d: Date = new Date()): Date {
  return new Date(startOfDay(toTz(d)).getTime());
}

/** Start of the business day `days` days before the day containing `d`. */
export function businessDaysAgo(days: number, d: Date = new Date()): Date {
  return new Date(addDays(startOfDay(toTz(d)), -days).getTime());
}

/** Monday 00:00 (Europe/Sarajevo) of the week containing `d`. */
export function startOfBusinessWeek(d: Date = new Date()): Date {
  return new Date(startOfWeek(toTz(d), { weekStartsOn: 1 }).getTime());
}

/** "2026-12-05" → 00:00 of that day in Europe/Sarajevo (DST-aware). */
export function businessDayStart(key: string): Date {
  const [y, m, d] = key.split("-").map(Number) as [number, number, number];
  return new Date(new TZDate(y, m - 1, d, BUSINESS_TZ).getTime());
}

/** "yyyy-MM-dd" key of the business day containing `d`. */
export function businessDayKey(d: Date | string | number): string {
  return format(toTz(d), "yyyy-MM-dd");
}

const WEEKDAYS = ["Ponedjeljak", "Utorak", "Srijeda", "Četvrtak", "Petak", "Subota", "Nedjelja"];
export const weekdayName = (index: number) => WEEKDAYS[index] ?? "";
export const WEEKDAY_NAMES = WEEKDAYS;

/** "2026-12-05" business-day key → "05.12." for chart ticks. */
export const dayKeyShort = (key: string) => `${key.slice(8, 10)}.${key.slice(5, 7)}.`;
/** "2026-12-05" → "05.12.2026" */
export const dayKeyLong = (key: string) => `${key.slice(8, 10)}.${key.slice(5, 7)}.${key.slice(0, 4)}`;

/** "Subota, 05.12.2026" in the business time zone. */
export function formatLongDate(d: Date | string | number = new Date()): string {
  const local = toTz(d);
  return `${WEEKDAYS[(local.getDay() + 6) % 7]}, ${format(local, "dd.MM.yyyy")}`;
}
