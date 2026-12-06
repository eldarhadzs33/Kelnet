import { parseId, staffRoute } from "@/server/http/handler";
import { getTableDetail } from "@/server/services/waiter.service";

export const GET = staffRoute<{ tableId: string }>({ area: "waiter" }, async ({ ctx, params }) =>
  getTableDetail(ctx, parseId(params.tableId, "Sto")),
);
