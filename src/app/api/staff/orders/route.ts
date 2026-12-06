import { parseBody, staffRoute } from "@/server/http/handler";
import { createStaffOrder } from "@/server/services/order.service";
import { staffOrderSchema } from "@/features/orders/schemas";

/** Waiter enters a manual order for a table (approved immediately). */
export const POST = staffRoute({ area: "waiter" }, async ({ req, ctx }) =>
  createStaffOrder(ctx, await parseBody(req, staffOrderSchema)),
);
