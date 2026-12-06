import { parseBody, parseId, staffRoute } from "@/server/http/handler";
import { archiveCategory, updateCategory } from "@/server/services/menu.service";
import { categorySchema } from "@/features/menu/schemas";

export const PUT = staffRoute<{ id: string }>({ area: "manager" }, async ({ req, ctx, params }) =>
  updateCategory(ctx, parseId(params.id, "Kategorija"), await parseBody(req, categorySchema)),
);

/** Archives (soft-deletes) the category and its products. */
export const DELETE = staffRoute<{ id: string }>({ area: "manager" }, async ({ ctx, params }) =>
  archiveCategory(ctx, parseId(params.id, "Kategorija")),
);
