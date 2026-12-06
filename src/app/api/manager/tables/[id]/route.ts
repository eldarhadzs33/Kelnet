import { parseBody, parseId, staffRoute } from "@/server/http/handler";
import { updateTable } from "@/server/services/table.service";
import { tableSchema } from "@/features/tables/schemas";

export const PUT = staffRoute<{ id: string }>({ area: "manager" }, async ({ req, ctx, params }) =>
  updateTable(ctx, parseId(params.id, "Sto"), await parseBody(req, tableSchema)),
);
