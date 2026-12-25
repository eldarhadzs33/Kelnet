import { parseBody, staffRoute } from "@/server/http/handler";
import { createShift, listShiftsForManager } from "@/server/services/shift.service";
import { shiftSchema } from "@/features/shifts/schemas";

export const GET = staffRoute({ area: "manager" }, async ({ ctx }) => listShiftsForManager(ctx));

export const POST = staffRoute({ area: "manager" }, async ({ req, ctx }) =>
  createShift(ctx, await parseBody(req, shiftSchema)),
);
