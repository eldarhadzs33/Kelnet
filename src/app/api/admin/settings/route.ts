import { adminRoute, parseBody } from "@/server/http/handler";
import { getPlatformSettings, updatePlatformSettings } from "@/server/services/restaurant.service";
import { platformSettingsSchema } from "@/features/restaurants/schemas";

export const GET = adminRoute(async () => getPlatformSettings());

export const PUT = adminRoute(async ({ req, ctx }) =>
  updatePlatformSettings(ctx, await parseBody(req, platformSettingsSchema)),
);
