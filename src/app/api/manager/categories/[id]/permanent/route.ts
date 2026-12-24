import { parseId, staffRoute } from "@/server/http/handler";
import { deleteCategory } from "@/server/services/menu.service";

/** Permanently deletes the category and its products. Refused (409) once any was ordered. */
export const DELETE = staffRoute<{ id: string }>({ area: "manager" }, async ({ ctx, params }) =>
  deleteCategory(ctx, parseId(params.id, "Kategorija")),
);
