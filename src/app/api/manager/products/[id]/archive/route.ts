import { z } from "zod";
import { parseBody, parseId, staffRoute } from "@/server/http/handler";
import { setProductArchived } from "@/server/services/menu.service";

const schema = z.object({ archived: z.boolean() });

export const POST = staffRoute<{ id: string }>({ area: "manager" }, async ({ req, ctx, params }) =>
  setProductArchived(ctx, parseId(params.id, "Proizvod"), (await parseBody(req, schema)).archived),
);
