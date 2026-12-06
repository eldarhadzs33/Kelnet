import { TZDate } from "@date-fns/tz";
import { BUSINESS_TZ } from "@/lib/time";
import type { OpeningHours } from "./schemas";

/** Opening hours for today in the business time zone (Mon=0 … Sun=6), or null if unknown. */
export function todaysHours(hours: unknown, now: Date = new Date()) {
  if (!Array.isArray(hours)) return null;
  const local = new TZDate(now, BUSINESS_TZ);
  const day = (local.getDay() + 6) % 7;
  const entry = (hours as OpeningHours).find((h) => h.day === day);
  if (!entry) return null;
  if (entry.closed) return { label: "Danas zatvoreno", closed: true };
  const close = entry.close === "00:00" ? "24:00" : entry.close;
  return { label: `Danas ${entry.open}–${close}`, closed: false };
}
