import { parseBody, parseId, staffRoute } from "@/server/http/handler";
import { updateStaff } from "@/server/services/staff.service";
import { updateStaffSchema } from "@/features/staff/schemas";

export const PUT = staffRoute<{ id: string }>({ area: "manager" }, async ({ req, ctx, params }) =>
  updateStaff(ctx, parseId(params.id, "Zaposlenik"), await parseBody(req, updateStaffSchema)),
);
