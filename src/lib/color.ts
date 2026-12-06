/** Small colour helpers for tenant branding (hex input validated by the settings schema). */

function hexToRgb(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1]!, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function luminance([r, g, b]: [number, number, number]) {
  const ch = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
}

/** Text colour (white or ink) with the better contrast on top of `hex`. */
export function readableOn(hex: string): string {
  const rgb = hexToRgb(hex);
  if (!rgb) return "#ffffff";
  const l = luminance(rgb);
  const onWhite = 1.05 / (l + 0.05);
  const onInk = (l + 0.05) / (luminance([27, 32, 30]) + 0.05);
  return onWhite >= onInk ? "#ffffff" : "#1b201e";
}

/** Safe brand colour: falls back to SmartOrder emerald when the stored value is malformed. */
export function safeHex(hex: string | null | undefined, fallback = "#047857"): string {
  return hex && hexToRgb(hex) ? hex : fallback;
}
