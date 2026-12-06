/**
 * Money helpers. All amounts are integer minor units (1 KM = 100 minor units).
 * Never use floating point arithmetic for money – only for parsing user input once.
 */

export type MinorUnits = number;

export function assertMinor(value: number): asserts value is MinorUnits {
  if (!Number.isSafeInteger(value)) {
    throw new Error(`Invalid money amount (expected integer minor units): ${value}`);
  }
}

/** 1250 → "12,50 KM" (thousands separated by "."). */
export function formatMoney(minor: MinorUnits, currency = "KM"): string {
  assertMinor(minor);
  const negative = minor < 0;
  const abs = Math.abs(minor);
  const whole = Math.floor(abs / 100);
  const cents = abs % 100;
  const wholeStr = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${negative ? "-" : ""}${wholeStr},${cents.toString().padStart(2, "0")} ${currency}`;
}

/** "12,50" / "12.50" / "12" → 1250. Returns null for invalid input. */
export function parseMoneyInput(input: string): MinorUnits | null {
  const normalized = input.trim().replace(/\s/g, "").replace(/KM$/i, "");
  if (!/^\d{1,7}([.,]\d{1,2})?$/.test(normalized)) return null;
  const [whole, fraction = ""] = normalized.split(/[.,]/);
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}

/** 1250 → "12,50" (for form inputs). */
export function minorToInput(minor: MinorUnits): string {
  return formatMoney(minor, "").trim().replace(/\./g, "");
}

export function sumMinor(values: readonly MinorUnits[]): MinorUnits {
  return values.reduce((acc, v) => {
    assertMinor(v);
    return acc + v;
  }, 0);
}

/** Whole KM for chart axes: 45000 → "450", 1234500 → "12.345". */
export function formatKmAxis(minor: MinorUnits): string {
  return Math.round(minor / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}
