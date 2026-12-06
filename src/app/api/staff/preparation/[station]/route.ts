import { z } from "zod";
import { AppError } from "@/lib/errors";
import { parseQuery, staffRoute } from "@/server/http/handler";
import { getStationBoard, getStationHistory, getStationProducts } from "@/server/services/preparation.service";

const stations = { kitchen: "KITCHEN", bar: "BAR", waiter: "WAITER" } as const;
const querySchema = z.object({ view: z.enum(["board", "history", "products"]).default("board") });

/** GET /api/staff/preparation/kitchen|bar|waiter?view=board|history|products */
export const GET = staffRoute<{ station: string }>({}, async ({ req, ctx, params }) => {
  const station = stations[params.station as keyof typeof stations];
  if (!station) throw new AppError("NOT_FOUND", "Nepoznata stanica.");
  if (station === "KITCHEN" && !ctx.modules.has("KITCHEN_DISPLAY")) {
    throw new AppError("MODULE_DISABLED", "Kuhinjski modul nije aktivan.");
  }
  if (station === "BAR" && !ctx.modules.has("BAR_DISPLAY")) {
    throw new AppError("MODULE_DISABLED", "Modul šanka nije aktivan.");
  }
  const { view } = parseQuery(req, querySchema);
  if (view === "history") return { history: await getStationHistory(ctx, station) };
  if (view === "products") return { products: await getStationProducts(ctx, station) };
  return getStationBoard(ctx, station);
});
