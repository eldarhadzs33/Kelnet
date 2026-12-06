import type { Jsonify } from "@/lib/jsonify";
import type {
  getAdminOverview,
  getPlatformSettings,
  getRestaurantForAdmin,
  listRestaurants,
  listSubscriptions,
} from "@/server/services/restaurant.service";

export type AdminOverviewData = Jsonify<Awaited<ReturnType<typeof getAdminOverview>>>;
export type AdminRestaurantRow = Jsonify<Awaited<ReturnType<typeof listRestaurants>>>[number];
export type AdminRestaurantDetail = Jsonify<Awaited<ReturnType<typeof getRestaurantForAdmin>>>;
export type AdminSubscriptionRow = Jsonify<Awaited<ReturnType<typeof listSubscriptions>>>[number];
export type PlatformSettingsData = Jsonify<Awaited<ReturnType<typeof getPlatformSettings>>>;

export const ADMIN_KEYS = {
  all: ["admin"],
  overview: ["admin", "overview"],
  restaurants: ["admin", "restaurants"],
  restaurant: (id: string) => ["admin", "restaurant", id],
  subscriptions: ["admin", "subscriptions"],
  settings: ["admin", "settings"],
} as const;
