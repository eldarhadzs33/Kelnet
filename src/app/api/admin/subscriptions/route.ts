import { adminRoute } from "@/server/http/handler";
import { listSubscriptions } from "@/server/services/restaurant.service";

export const GET = adminRoute(async () => ({ subscriptions: await listSubscriptions() }));
