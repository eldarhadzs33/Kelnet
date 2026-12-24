import { parseBody, parseId, staffRoute } from "@/server/http/handler";
import { deleteStaff, updateStaff } from "@/server/services/staff.service";
import { updateStaffSchema } from "@/features/staff/schemas";

export const PUT = staffRoute<{ id: string }>({ area: "manager" }, async ({ req, ctx, params }) =>
  updateStaff(ctx, parseId(params.id, "Zaposlenik"), await parseBody(req, updateStaffSchema)),
);

/** Permanently removes the staff member (and their account if they work nowhere else). */
export const DELETE = staffRoute<{ id: string }>({ area: "manager" }, async ({ ctx, params }) =>
  deleteStaff(ctx, parseId(params.id, "Zaposlenik")),
);
