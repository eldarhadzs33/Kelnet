import { NextResponse, type NextRequest } from "next/server";
import { AppError } from "@/lib/errors";
import { joinTable } from "@/server/services/customer-session.service";
import { clientIp } from "@/server/rate-limit";
import { requestOrigin, setCustomerCookie } from "@/server/customer-cookie";

/**
 * Target of the printed table QR code. Validates the secret token, opens/joins the table visit
 * according to the restaurant's access policy, stores the device session in an httpOnly cookie
 * and redirects to the menu. The QR token never ends up in the customer's address bar afterwards.
 */
export async function GET(req: NextRequest, ctx: RouteContext<"/r/[slug]/table/[qrToken]">) {
  const { slug, qrToken } = await ctx.params;
  const origin = requestOrigin(req);
  const base = new URL(`/r/${encodeURIComponent(slug)}/menu`, origin);
  try {
    const result = await joinTable({
      slug,
      qrToken,
      ip: clientIp(req.headers),
      userAgent: req.headers.get("user-agent"),
    });
    if (result.status === "JOINED") {
      base.searchParams.set("welcome", "1");
      const res = NextResponse.redirect(base, 303);
      setCustomerCookie(req, res, slug, result.token, result.expiresAt);
      return res;
    }
    if (result.status === "PIN_REQUIRED") {
      return NextResponse.redirect(
        new URL(`/r/${encodeURIComponent(slug)}/join?t=${encodeURIComponent(qrToken)}`, origin),
        303,
      );
    }
    base.searchParams.set("notice", result.status === "WAITING_FOR_WAITER" ? "waiting" : "disabled");
    base.searchParams.set("t", qrToken);
    return NextResponse.redirect(base, 303);
  } catch (error) {
    base.searchParams.set("notice", error instanceof AppError && error.code === "RATE_LIMITED" ? "rate" : "invalid");
    return NextResponse.redirect(base, 303);
  }
}
