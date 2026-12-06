import { NextResponse, type NextRequest } from "next/server";

/**
 * Coarse gate only: send visitors without an Auth.js session cookie to /login before rendering
 * staff areas. Real authentication + authorization (role, tenant, module, active account) is
 * re-checked on the server in every layout and route handler.
 */
const SESSION_COOKIES = ["authjs.session-token", "__Secure-authjs.session-token"];

export function proxy(req: NextRequest) {
  const hasSession = SESSION_COOKIES.some((name) => req.cookies.has(name));
  if (!hasSession) {
    const url = new URL("/login", req.url);
    url.searchParams.set("next", req.nextUrl.pathname);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/waiter/:path*", "/kitchen/:path*", "/bar/:path*", "/manager/:path*", "/admin/:path*"],
};
