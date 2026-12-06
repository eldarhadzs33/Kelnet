import { z } from "zod";
import { parseId, parseQuery, staffRoute } from "@/server/http/handler";
import { getTableQr, qrPng, qrSvg } from "@/server/services/table.service";

const schema = z.object({
  format: z.enum(["png", "svg", "json"]).default("png"),
  download: z.enum(["0", "1"]).default("0"),
});

/** QR code for a table: PNG (download), SVG (print) or JSON (url only). */
export const GET = staffRoute<{ id: string }>({ area: "manager" }, async ({ req, ctx, params }) => {
  const q = parseQuery(req, schema);
  const { table, url } = await getTableQr(ctx, parseId(params.id, "Sto"));
  if (q.format === "json") return { url, number: table.number, name: table.name };
  const filename = `${ctx.restaurant.slug}-sto-${table.number}.${q.format}`;
  const headers: Record<string, string> = { "Cache-Control": "no-store" };
  if (q.download === "1") headers["Content-Disposition"] = `attachment; filename="${filename}"`;
  if (q.format === "svg") {
    return new Response(await qrSvg(url), { headers: { ...headers, "Content-Type": "image/svg+xml" } });
  }
  return new Response(new Uint8Array(await qrPng(url)), { headers: { ...headers, "Content-Type": "image/png" } });
});
