import { parseBody, parseId, staffRoute } from "@/server/http/handler";
import { updateItemStatus } from "@/server/services/order.service";
import { itemStatusSchema } from "@/features/orders/schemas";

/** Advance one item at the caller's station (station access is checked in the service). */
export const POST = staffRoute<{ itemId: string }>({}, async ({ req, ctx, params }) => {
  const { status } = await parseBody(req, itemStatusSchema);
  return updateItemStatus(ctx, parseId(params.itemId, "Stavka"), status);
});
