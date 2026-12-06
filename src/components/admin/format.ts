/** "1 dan", "2 dana", "21 dan", "11 dana" – Bosnian count of days. */
export function daysLabel(n: number): string {
  const abs = Math.abs(n);
  return `${abs} ${abs % 10 === 1 && abs % 100 !== 11 ? "dan" : "dana"}`;
}

/** Whole days from `now` until `date` (negative when already past). */
export function daysUntil(date: string | Date, now: Date): number {
  return Math.ceil((new Date(date).getTime() - now.getTime()) / 86_400_000);
}

/** Short human description of a subscription's expiry relative to now. */
export function expiryText(date: string | Date, now: Date): string {
  const d = daysUntil(date, now);
  if (d < 0) return `isteklo prije ${daysLabel(d)}`;
  if (d === 0) return "ističe danas";
  return `ističe za ${daysLabel(d)}`;
}
