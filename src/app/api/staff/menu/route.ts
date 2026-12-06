import { staffRoute } from "@/server/http/handler";
import { getPublicMenu } from "@/server/services/menu.service";

/** Menu for the waiter's manual-order picker (own restaurant only). */
export const GET = staffRoute({ area: "waiter" }, async ({ ctx }) => getPublicMenu(ctx.restaurant.slug));
