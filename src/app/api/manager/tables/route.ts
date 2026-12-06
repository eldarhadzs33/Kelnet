import { parseBody, staffRoute } from "@/server/http/handler";
import { createTable, listTablesForManager } from "@/server/services/table.service";
import { tableSchema } from "@/features/tables/schemas";

export const GET = staffRoute({ area: "manager" }, async ({ ctx }) => ({ tables: await listTablesForManager(ctx) }));

export const POST = staffRoute({ area: "manager" }, async ({ req, ctx }) =>
  createTable(ctx, await parseBody(req, tableSchema)),
);
