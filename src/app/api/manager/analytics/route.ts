import { z } from "zod";
import { parseQuery, staffRoute } from "@/server/http/handler";
import { getManagerAnalytics } from "@/server/services/analytics.service";

const schema = z.object({
  days: z.coerce
    .number()
    .int()
    .refine((d) => [7, 14, 30].includes(d))
    .default(30),
});

export const GET = staffRoute({ area: "manager" }, async ({ req, ctx }) =>
  getManagerAnalytics(ctx, parseQuery(req, schema).days),
);
