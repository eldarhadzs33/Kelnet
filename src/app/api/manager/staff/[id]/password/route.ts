import { parseBody, parseId, staffRoute } from "@/server/http/handler";
import { resetStaffPassword } from "@/server/services/staff.service";
import { resetPasswordSchema } from "@/features/staff/schemas";

export const POST = staffRoute<{ id: string }>({ area: "manager" }, async ({ req, ctx, params }) =>
  resetStaffPassword(ctx, parseId(params.id, "Zaposlenik"), (await parseBody(req, resetPasswordSchema)).password),
);
