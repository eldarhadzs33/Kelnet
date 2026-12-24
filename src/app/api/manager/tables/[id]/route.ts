import { parseBody, parseId, staffRoute } from "@/server/http/handler";
import { deleteTable, updateTable } from "@/server/services/table.service";
import { tableSchema } from "@/features/tables/schemas";

export const PUT = staffRoute<{ id: string }>({ area: "manager" }, async ({ req, ctx, params }) =>
  updateTable(ctx, parseId(params.id, "Sto"), await parseBody(req, tableSchema)),
);

/** Permanently deletes the table and its QR code. Refused (409) once it has visit history. */
export const DELETE = staffRoute<{ id: string }>({ area: "manager" }, async ({ ctx, params }) =>
  deleteTable(ctx, parseId(params.id, "Sto")),
);
