import { parseBody, staffRoute } from "@/server/http/handler";
import { createStaff, listStaff } from "@/server/services/staff.service";
import { createStaffSchema } from "@/features/staff/schemas";

export const GET = staffRoute({ area: "manager" }, async ({ ctx }) => ({ staff: await listStaff(ctx) }));

export const POST = staffRoute({ area: "manager" }, async ({ req, ctx }) =>
  createStaff(ctx, await parseBody(req, createStaffSchema)),
);
