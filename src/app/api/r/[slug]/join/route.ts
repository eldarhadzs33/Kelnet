import { NextResponse } from "next/server";
import { parseBody, publicRoute } from "@/server/http/handler";
import { joinTable } from "@/server/services/customer-session.service";
import { joinTableSchema } from "@/features/tables/schemas";
import { clientIp } from "@/server/rate-limit";
import { setCustomerCookie } from "@/server/customer-cookie";

/** Join a table visit (used by the PIN form; the QR link itself goes through /r/[slug]/table/[token]). */
export const POST = publicRoute<{ slug: string }>(async ({ req, params }) => {
  const body = await parseBody(req, joinTableSchema);
  const result = await joinTable({
    slug: params.slug,
    qrToken: body.qrToken,
    pin: body.pin,
    ip: clientIp(req.headers),
    userAgent: req.headers.get("user-agent"),
  });
  if (result.status !== "JOINED") return NextResponse.json(result);
  const res = NextResponse.json({ status: "JOINED" });
  setCustomerCookie(req, res, params.slug, result.token, result.expiresAt);
  return res;
});
