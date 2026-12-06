import { publicRoute } from "@/server/http/handler";
import { getPublicMenu } from "@/server/services/menu.service";

/** Public digital menu (no session needed to browse). */
export const GET = publicRoute<{ slug: string }>(async ({ params }) => getPublicMenu(params.slug));
