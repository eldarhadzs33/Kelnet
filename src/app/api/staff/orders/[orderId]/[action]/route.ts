import { AppError } from "@/lib/errors";
import { parseBody, parseId, staffRoute } from "@/server/http/handler";
import {
  acceptOrder,
  cancelOrder,
  deliverOrder,
  rejectOrder,
  updateStationItems,
} from "@/server/services/order.service";
import { reasonSchema, stationActionSchema } from "@/features/orders/schemas";

const WAITER_ACTIONS = new Set(["accept", "reject", "cancel", "deliver"]);

/**
 * POST /api/staff/orders/:id/accept | reject | cancel | deliver   (waiter/manager)
 * POST /api/staff/orders/:id/station {station, action}           (kitchen/bar/waiter at own station)
 */
export const POST = staffRoute<{ orderId: string; action: string }>({}, async ({ req, ctx, params }) => {
  const id = parseId(params.orderId, "Narudžba");
  if (WAITER_ACTIONS.has(params.action) && !["MANAGER", "WAITER"].includes(ctx.role)) {
    throw new AppError("FORBIDDEN", "Samo konobar ili menadžer mogu upravljati narudžbama.");
  }
  if (WAITER_ACTIONS.has(params.action) && !ctx.modules.has("CORE_ORDERING")) {
    throw new AppError("MODULE_DISABLED", "Modul naručivanja nije aktivan.");
  }
  switch (params.action) {
    case "accept":
      return acceptOrder(ctx, id);
    case "reject":
      return rejectOrder(ctx, id, (await parseBody(req, reasonSchema)).reason);
    case "cancel":
      return cancelOrder(ctx, id, (await parseBody(req, reasonSchema)).reason);
    case "deliver":
      return deliverOrder(ctx, id);
    case "station": {
      // Station access (incl. module state) is enforced in the service.
      const body = await parseBody(req, stationActionSchema);
      return updateStationItems(ctx, id, body.station, body.action);
    }
    default:
      throw new AppError("NOT_FOUND", "Nepoznata radnja.");
  }
});
