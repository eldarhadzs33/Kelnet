import type { OpeningHours } from "./schemas";

/** Default opening hours for new restaurants (Mon=0 … Sun=6). */
export const DEFAULT_OPENING_HOURS: OpeningHours = [0, 1, 2, 3, 4, 5, 6].map((day) => ({
  day,
  open: day >= 5 ? "08:00" : "07:00",
  close: day >= 4 && day <= 5 ? "00:00" : "23:00",
  closed: false,
}));
