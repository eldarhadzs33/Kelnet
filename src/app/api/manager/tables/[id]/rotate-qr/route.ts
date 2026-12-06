import { parseId, staffRoute } from "@/server/http/handler";
import { rotateQrToken } from "@/server/services/table.service";

export const POST = staffRoute<{ id: string }>({ area: "manager" }, async ({ ctx, params }) =>
  rotateQrToken(ctx, parseId(params.id, "Sto")),
);
