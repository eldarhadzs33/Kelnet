import { parseId, staffRoute } from "@/server/http/handler";
import { openTable } from "@/server/services/waiter.service";

export const POST = staffRoute<{ tableId: string }>({ area: "waiter" }, async ({ ctx, params }) =>
  openTable(ctx, parseId(params.tableId, "Sto")),
);
