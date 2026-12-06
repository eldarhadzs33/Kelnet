import { parseBody, parseId, staffRoute } from "@/server/http/handler";
import { setProductAvailability } from "@/server/services/preparation.service";
import { availabilitySchema } from "@/features/menu/schemas";

/** Mark a product (un)available. Kitchen/bar may only toggle products of their own station. */
export const POST = staffRoute<{ productId: string }>({}, async ({ req, ctx, params }) => {
  const { available } = await parseBody(req, availabilitySchema);
  return setProductAvailability(ctx, parseId(params.productId, "Proizvod"), available);
});
