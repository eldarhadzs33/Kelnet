import "server-only";
import { cache } from "react";
import { getPublicMenu, getPublicRestaurant } from "@/server/services/menu.service";

/** Request-scoped memoisation: the customer layout and page share one DB lookup. */
export const loadPublicRestaurant = cache(getPublicRestaurant);

export const loadPublicMenu = cache(async (slug: string) => {
  try {
    return await getPublicMenu(slug);
  } catch {
    return null;
  }
});
