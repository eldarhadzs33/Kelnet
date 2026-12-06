import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { z, ZodError, type ZodType } from "zod";
import { AppError, isUniqueViolation } from "@/lib/errors";
import {
  requireStaff,
  requireSuperAdmin,
  type AdminContext,
  type StaffContext,
  type StaffRequirement,
} from "@/server/authorization/context";

/**
 * Route-handler wrappers. Every API endpoint goes through one of these so that
 * authentication, authorization, origin checks, validation and error mapping are uniform.
 */

type Params = Record<string, string | string[]>;
type Segment<P> = { params: Promise<P> };

export interface HandlerArgs<C, P> {
  req: NextRequest;
  ctx: C;
  params: P;
}

export function errorResponse(error: unknown): NextResponse {
  if (error instanceof AppError) {
    return NextResponse.json(
      { error: { code: error.code, message: error.message, details: error.details ?? null } },
      { status: error.status },
    );
  }
  if (error instanceof ZodError) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION",
          message: "Podaci nisu ispravni.",
          details: z.flattenError(error),
        },
      },
      { status: 422 },
    );
  }
  if (isUniqueViolation(error)) {
    return NextResponse.json(
      { error: { code: "CONFLICT", message: "Zapis s ovim podacima već postoji.", details: null } },
      { status: 409 },
    );
  }
  console.error("[api] unhandled error", error);
  return NextResponse.json(
    { error: { code: "INTERNAL", message: "Došlo je do greške na serveru.", details: null } },
    { status: 500 },
  );
}

function toResponse(data: unknown): Response {
  if (data instanceof Response) return data;
  return NextResponse.json(data ?? { ok: true }, { headers: { "Cache-Control": "no-store" } });
}

/**
 * Basic CSRF defence for cookie-authenticated mutations: the browser's Origin header must match
 * the host the request was sent to. (Auth cookies are also SameSite=Lax.)
 */
function assertSameOrigin(req: NextRequest) {
  if (req.method === "GET" || req.method === "HEAD") return;
  const origin = req.headers.get("origin");
  if (!origin) return; // non-browser clients (tests, curl) do not send Origin
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  try {
    if (new URL(origin).host !== host) throw new Error("mismatch");
  } catch {
    throw new AppError("FORBIDDEN", "Neispravan izvor zahtjeva.");
  }
}

function wrap<C, P extends Params>(
  resolveCtx: (req: NextRequest) => Promise<C>,
  fn: (args: HandlerArgs<C, P>) => Promise<unknown>,
) {
  return async (req: NextRequest, segment: Segment<P>): Promise<Response> => {
    try {
      assertSameOrigin(req);
      const ctx = await resolveCtx(req);
      const params = (await segment?.params) ?? ({} as P);
      return toResponse(await fn({ req, ctx, params }));
    } catch (error) {
      return errorResponse(error);
    }
  };
}

/** Endpoint for authenticated restaurant staff (tenant taken from the membership). */
export function staffRoute<P extends Params = Params>(
  requirement: StaffRequirement,
  fn: (args: HandlerArgs<StaffContext, P>) => Promise<unknown>,
) {
  return wrap<StaffContext, P>(() => requireStaff(requirement), fn);
}

/** Endpoint for the platform super administrator. */
export function adminRoute<P extends Params = Params>(fn: (args: HandlerArgs<AdminContext, P>) => Promise<unknown>) {
  return wrap<AdminContext, P>(() => requireSuperAdmin(), fn);
}

/** Public endpoint (customer or anonymous). Authorization happens inside the service. */
export function publicRoute<P extends Params = Params>(fn: (args: HandlerArgs<null, P>) => Promise<unknown>) {
  return wrap<null, P>(async () => null, fn);
}

/** Parse and validate a JSON body. */
export async function parseBody<T>(req: NextRequest, schema: ZodType<T>): Promise<T> {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    throw new AppError("BAD_REQUEST", "Tijelo zahtjeva nije ispravan JSON.");
  }
  const result = schema.safeParse(json);
  if (!result.success) {
    throw new AppError("VALIDATION", "Podaci nisu ispravni.", z.flattenError(result.error));
  }
  return result.data;
}

/** Parse and validate URL search params. */
export function parseQuery<T>(req: NextRequest, schema: ZodType<T>): T {
  const obj = Object.fromEntries(req.nextUrl.searchParams.entries());
  const result = schema.safeParse(obj);
  if (!result.success) {
    throw new AppError("VALIDATION", "Parametri nisu ispravni.", z.flattenError(result.error));
  }
  return result.data;
}

export const uuidParam = z.string().uuid();
export function parseId(value: string | string[] | undefined, what = "Zapis"): string {
  const r = uuidParam.safeParse(value);
  if (!r.success) throw new AppError("NOT_FOUND", `${what} nije pronađen.`);
  return r.data;
}
