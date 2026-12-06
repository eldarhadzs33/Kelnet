import { staffRoute } from "@/server/http/handler";
import { getManagerOverview } from "@/server/services/analytics.service";

export const GET = staffRoute({ area: "manager" }, async ({ ctx }) => getManagerOverview(ctx));
