import { parseBody, parseId, staffRoute } from "@/server/http/handler";
import { deleteProduct, updateProduct } from "@/server/services/menu.service";
import { productSchema } from "@/features/menu/schemas";

export const PUT = staffRoute<{ id: string }>({ area: "manager" }, async ({ req, ctx, params }) =>
  updateProduct(ctx, parseId(params.id, "Proizvod"), await parseBody(req, productSchema)),
);

/** Permanently deletes the product. Refused (409) once it has order history. */
export const DELETE = staffRoute<{ id: string }>({ area: "manager" }, async ({ ctx, params }) =>
  deleteProduct(ctx, parseId(params.id, "Proizvod")),
);
