import { parseQuery, staffRoute } from "@/server/http/handler";
import { listOrders, orderListQuerySchema } from "@/server/services/order-query.service";

export const GET = staffRoute({ area: "manager" }, async ({ req, ctx }) =>
  listOrders(ctx, parseQuery(req, orderListQuerySchema)),
);
