import { parseBody, staffRoute } from "@/server/http/handler";
import { getRestaurantSettings, updateRestaurantSettings } from "@/server/services/restaurant.service";
import { restaurantSettingsSchema } from "@/features/restaurants/schemas";

export const GET = staffRoute({ area: "manager" }, async ({ ctx }) => getRestaurantSettings(ctx));

export const PUT = staffRoute({ area: "manager" }, async ({ req, ctx }) =>
  updateRestaurantSettings(ctx, await parseBody(req, restaurantSettingsSchema)),
);
