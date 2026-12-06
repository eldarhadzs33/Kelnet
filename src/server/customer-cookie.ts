import "server-only";
import type { NextRequest, NextResponse } from "next/server";
import { customerCookieName } from "@/features/tables/customer-session";

/** httpOnly bearer cookie for an authorised customer device. */
export function setCustomerCookie(req: NextRequest, res: NextResponse, slug: string, token: string, expiresAt: Date) {
  res.cookies.set(customerCookieName(slug), token, {
    httpOnly: true,
    sameSite: "lax",
    secure: (req.headers.get("x-forwarded-proto") ?? req.nextUrl.protocol.replace(":", "")) === "https",
    path: "/",
    expires: expiresAt,
  });
}

export function readCustomerToken(req: NextRequest, slug: string): string | undefined {
  return req.cookies.get(customerCookieName(slug))?.value;
}

/**
 * Origin the browser actually used (e.g. http://192.168.0.19:3000 from a phone). `req.url` reflects
 * the server's bind address (0.0.0.0) when started with `-H 0.0.0.0`, so build it from headers.
 */
export function requestOrigin(req: NextRequest): string {
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? req.nextUrl.host;
  const proto = req.headers.get("x-forwarded-proto") ?? req.nextUrl.protocol.replace(":", "");
  return `${proto}://${host}`;
}
