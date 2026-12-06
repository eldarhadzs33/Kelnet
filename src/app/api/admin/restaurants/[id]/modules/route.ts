import { adminRoute, parseBody, parseId } from "@/server/http/handler";
import { setRestaurantModule } from "@/server/services/restaurant.service";
import { moduleToggleSchema } from "@/features/restaurants/schemas";

/** Toggle a feature flag. Planned (unimplemented) modules cannot be enabled. */
export const POST = adminRoute<{ id: string }>(async ({ req, ctx, params }) => {
  const body = await parseBody(req, moduleToggleSchema);
  return setRestaurantModule(ctx, parseId(params.id, "Objekat"), body.module, body.enabled);
});
