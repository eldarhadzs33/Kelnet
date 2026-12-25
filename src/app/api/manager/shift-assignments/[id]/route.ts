import { parseBody, parseId, staffRoute } from "@/server/http/handler";
import { deleteAssignment, updateAssignment } from "@/server/services/shift.service";
import { assignmentSchema } from "@/features/shifts/schemas";

export const PUT = staffRoute<{ id: string }>({ area: "manager" }, async ({ req, ctx, params }) =>
  updateAssignment(ctx, parseId(params.id, "Rejon"), await parseBody(req, assignmentSchema)),
);

export const DELETE = staffRoute<{ id: string }>({ area: "manager" }, async ({ ctx, params }) =>
  deleteAssignment(ctx, parseId(params.id, "Rejon")),
);
