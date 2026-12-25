import { parseBody, parseId, staffRoute } from "@/server/http/handler";
import { deleteShift, updateShift } from "@/server/services/shift.service";
import { shiftSchema } from "@/features/shifts/schemas";

export const PUT = staffRoute<{ id: string }>({ area: "manager" }, async ({ req, ctx, params }) =>
  updateShift(ctx, parseId(params.id, "Smjena"), await parseBody(req, shiftSchema)),
);

/** Deletes the shift together with its table sections. */
export const DELETE = staffRoute<{ id: string }>({ area: "manager" }, async ({ ctx, params }) =>
  deleteShift(ctx, parseId(params.id, "Smjena")),
);
