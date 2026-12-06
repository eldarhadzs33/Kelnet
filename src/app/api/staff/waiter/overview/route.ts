import { staffRoute } from "@/server/http/handler";
import { getWaiterOverview } from "@/server/services/waiter.service";

export const GET = staffRoute({ area: "waiter" }, async ({ ctx }) => getWaiterOverview(ctx));
