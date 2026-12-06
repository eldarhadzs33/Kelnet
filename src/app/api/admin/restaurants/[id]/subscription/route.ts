import { adminRoute, parseBody, parseId } from "@/server/http/handler";
import { updateSubscription } from "@/server/services/restaurant.service";
import { subscriptionSchema } from "@/features/restaurants/schemas";

export const PUT = adminRoute<{ id: string }>(async ({ req, ctx, params }) =>
  updateSubscription(ctx, parseId(params.id, "Objekat"), await parseBody(req, subscriptionSchema)),
);
