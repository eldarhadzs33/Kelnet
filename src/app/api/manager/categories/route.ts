import { parseBody, staffRoute } from "@/server/http/handler";
import { createCategory, listMenuForManager } from "@/server/services/menu.service";
import { categorySchema } from "@/features/menu/schemas";

export const GET = staffRoute({ area: "manager" }, async ({ ctx }) => listMenuForManager(ctx));

export const POST = staffRoute({ area: "manager" }, async ({ req, ctx }) =>
  createCategory(ctx, await parseBody(req, categorySchema)),
);
