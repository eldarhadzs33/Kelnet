import { adminRoute, parseBody, parseId } from "@/server/http/handler";
import { getRestaurantForAdmin, updateRestaurant } from "@/server/services/restaurant.service";
import { updateRestaurantSchema } from "@/features/restaurants/schemas";

export const GET = adminRoute<{ id: string }>(async ({ params }) =>
  getRestaurantForAdmin(parseId(params.id, "Objekat")),
);

export const PUT = adminRoute<{ id: string }>(async ({ req, ctx, params }) =>
  updateRestaurant(ctx, parseId(params.id, "Objekat"), await parseBody(req, updateRestaurantSchema)),
);
