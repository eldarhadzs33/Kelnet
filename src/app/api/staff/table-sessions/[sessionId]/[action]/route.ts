import { AppError } from "@/lib/errors";
import { parseId, staffRoute } from "@/server/http/handler";
import { regeneratePin } from "@/server/services/waiter.service";
import { closeEmptyVisit } from "@/server/services/billing.service";

/** POST /api/staff/table-sessions/:id/pin | /close */
export const POST = staffRoute<{ sessionId: string; action: string }>({ area: "waiter" }, async ({ ctx, params }) => {
  const id = parseId(params.sessionId, "Posjeta");
  switch (params.action) {
    case "pin":
      return regeneratePin(ctx, id);
    case "close":
      return closeEmptyVisit(ctx, id);
    default:
      throw new AppError("NOT_FOUND", "Nepoznata radnja.");
  }
});
