import { parseBody, staffRoute } from "@/server/http/handler";
import { reorderCategories } from "@/server/services/menu.service";
import { reorderSchema } from "@/features/menu/schemas";

export const POST = staffRoute({ area: "manager" }, async ({ req, ctx }) =>
  reorderCategories(ctx, (await parseBody(req, reorderSchema)).ids),
);
