import { parseId, staffRoute } from "@/server/http/handler";
import { resolveServiceRequest } from "@/server/services/service-request.service";

export const POST = staffRoute<{ requestId: string }>({ area: "waiter" }, async ({ ctx, params }) =>
  resolveServiceRequest(ctx, parseId(params.requestId, "Zahtjev")),
);
