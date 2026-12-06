import { parseId, staffRoute } from "@/server/http/handler";
import { getOrderDetail } from "@/server/services/order-query.service";

export const GET = staffRoute<{ id: string }>({ area: "manager" }, async ({ ctx, params }) =>
  getOrderDetail(ctx, parseId(params.id, "Narudžba")),
);
