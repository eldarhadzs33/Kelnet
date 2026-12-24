import { parseId, staffRoute } from "@/server/http/handler";
import { restoreCategory } from "@/server/services/menu.service";

/** Brings an archived category back, together with the products archived with it. */
export const POST = staffRoute<{ id: string }>({ area: "manager" }, async ({ ctx, params }) =>
  restoreCategory(ctx, parseId(params.id, "Kategorija")),
);
