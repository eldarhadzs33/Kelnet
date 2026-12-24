/**
 * Typed application errors. Services throw these; route handlers map them to JSON responses.
 * `message` is user-facing Bosnian text; `code` is a stable machine-readable identifier.
 */
export type ErrorCode =
  | "BAD_REQUEST"
  | "VALIDATION"
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "RATE_LIMITED"
  | "MODULE_DISABLED"
  | "SESSION_EXPIRED"
  | "ORDERING_DISABLED"
  | "INVALID_TRANSITION"
  | "PRODUCT_UNAVAILABLE"
  | "LIMIT_EXCEEDED"
  | "ALREADY_PAID"
  | "OPEN_ORDERS"
  | "INTERNAL";

const STATUS: Record<ErrorCode, number> = {
  BAD_REQUEST: 400,
  VALIDATION: 422,
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  RATE_LIMITED: 429,
  MODULE_DISABLED: 403,
  SESSION_EXPIRED: 401,
  ORDERING_DISABLED: 403,
  INVALID_TRANSITION: 409,
  PRODUCT_UNAVAILABLE: 409,
  LIMIT_EXCEEDED: 422,
  ALREADY_PAID: 409,
  OPEN_ORDERS: 409,
  INTERNAL: 500,
};

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly details?: unknown;

  constructor(code: ErrorCode, message: string, details?: unknown) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.status = STATUS[code];
    this.details = details;
  }
}

export const notFound = (what = "Zapis") => new AppError("NOT_FOUND", `${what} nije pronađen.`);
export const forbidden = (msg = "Nemate pristup ovoj radnji.") => new AppError("FORBIDDEN", msg);
export const conflict = (msg: string) => new AppError("CONFLICT", msg);

/** Prisma unique-constraint violation detection without importing runtime internals. */
export function isUniqueViolation(error: unknown, field?: string): boolean {
  if (typeof error !== "object" || error === null) return false;
  const e = error as { code?: string; meta?: { target?: unknown; driverAdapterError?: unknown } };
  if (e.code !== "P2002") return false;
  if (!field) return true;
  return JSON.stringify(e.meta ?? {}).includes(field);
}

/** Prisma foreign-key violation (P2003): the row is still referenced by another table. */
export function isForeignKeyViolation(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  return (error as { code?: string }).code === "P2003";
}
