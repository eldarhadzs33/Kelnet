/**
 * Shifts and table sections: pure rules shared by the manager screen, the waiter screen and
 * the services. Times are "HH:MM" in the restaurant's local time (24-hour clock).
 */

export interface ShiftTimes {
  startTime: string;
  endTime: string;
}

export interface TableRange {
  tableFrom: number;
  tableTo: number;
}

/** Minutes since midnight for "HH:MM". */
export function minutesOfDay(time: string): number {
  const [h = "0", m = "0"] = time.split(":");
  return Number(h) * 60 + Number(m);
}

/** True when the shift runs past midnight (e.g. 22:00–06:00). */
export const isOvernight = (s: ShiftTimes) => minutesOfDay(s.endTime) <= minutesOfDay(s.startTime);

/** Whether the shift is on at the given local time of day ("HH:MM"). Start inclusive, end exclusive. */
export function isShiftActiveAt(s: ShiftTimes, localTime: string): boolean {
  const now = minutesOfDay(localTime);
  const start = minutesOfDay(s.startTime);
  const end = minutesOfDay(s.endTime);
  return isOvernight(s) ? now >= start || now < end : now >= start && now < end;
}

export const rangesOverlap = (a: TableRange, b: TableRange) => a.tableFrom <= b.tableTo && b.tableFrom <= a.tableTo;

export const inRange = (tableNumber: number, r: TableRange) => tableNumber >= r.tableFrom && tableNumber <= r.tableTo;

/** "1–5", or "7" for a single table. */
export const formatRange = (r: TableRange) =>
  r.tableFrom === r.tableTo ? `${r.tableFrom}` : `${r.tableFrom}–${r.tableTo}`;

/** Table numbers not covered by any of the ranges. */
export function uncoveredTables(tableNumbers: number[], ranges: TableRange[]): number[] {
  return tableNumbers.filter((n) => !ranges.some((r) => inRange(n, r)));
}

/** Compress sorted table numbers into readable ranges: [1,2,3,5] → "1–3, 5". */
export function describeTableNumbers(numbers: number[]): string {
  const sorted = [...new Set(numbers)].sort((a, b) => a - b);
  const parts: string[] = [];
  for (let i = 0; i < sorted.length;) {
    let j = i;
    while (j + 1 < sorted.length && sorted[j + 1] === sorted[j]! + 1) j++;
    parts.push(formatRange({ tableFrom: sorted[i]!, tableTo: sorted[j]! }));
    i = j + 1;
  }
  return parts.join(", ");
}
