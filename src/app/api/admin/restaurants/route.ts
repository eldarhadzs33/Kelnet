import { adminRoute, parseBody } from "@/server/http/handler";
import { createRestaurant, listRestaurants } from "@/server/services/restaurant.service";
import { createRestaurantSchema } from "@/features/restaurants/schemas";

export const GET = adminRoute(async () => ({ restaurants: await listRestaurants() }));

export const POST = adminRoute(async ({ req, ctx }) =>
  createRestaurant(ctx, await parseBody(req, createRestaurantSchema)),
);
