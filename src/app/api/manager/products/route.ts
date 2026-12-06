import { parseBody, staffRoute } from "@/server/http/handler";
import { createProduct } from "@/server/services/menu.service";
import { productSchema } from "@/features/menu/schemas";

export const POST = staffRoute({ area: "manager" }, async ({ req, ctx }) =>
  createProduct(ctx, await parseBody(req, productSchema)),
);
