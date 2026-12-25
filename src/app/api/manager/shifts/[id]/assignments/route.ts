import { parseBody, parseId, staffRoute } from "@/server/http/handler";
import { createAssignment } from "@/server/services/shift.service";
import { assignmentSchema } from "@/features/shifts/schemas";

/** Assigns a table range to a waiter for this shift. */
export const POST = staffRoute<{ id: string }>({ area: "manager" }, async ({ req, ctx, params }) =>
  createAssignment(ctx, parseId(params.id, "Smjena"), await parseBody(req, assignmentSchema)),
);
