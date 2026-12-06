import { adminRoute } from "@/server/http/handler";
import { getAdminOverview } from "@/server/services/restaurant.service";

export const GET = adminRoute(async () => getAdminOverview());
