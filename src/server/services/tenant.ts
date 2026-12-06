import "server-only";
import { randomBytes, createHash } from "node:crypto";
import type { ModuleType } from "@/generated/prisma/enums";
import { db, type Tx } from "@/server/db";
import { AppError } from "@/lib/errors";

type Client = Tx | typeof db;

export async function getEnabledModules(restaurantId: string, client: Client = db) {
  const rows = await client.restaurantModule.findMany({
    where: { restaurantId, enabled: true },
    select: { module: true },
  });
  return new Set<ModuleType>(rows.map((r) => r.module));
}

export async function getSettingsOrThrow(restaurantId: string, client: Client = db) {
  const settings = await client.restaurantSettings.findUnique({ where: { restaurantId } });
  if (!settings) throw new AppError("NOT_FOUND", "Postavke objekta nisu pronađene.");
  return settings;
}

/** Row-level lock helpers for critical sections (must be called inside a transaction). */
export async function lockOrder(tx: Tx, orderId: string, restaurantId: string) {
  const rows = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM "Order" WHERE id = ${orderId}::uuid AND "restaurantId" = ${restaurantId}::uuid FOR UPDATE`;
  if (rows.length === 0) throw new AppError("NOT_FOUND", "Narudžba nije pronađena.");
}

export async function lockBill(tx: Tx, billId: string, restaurantId: string) {
  const rows = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM "Bill" WHERE id = ${billId}::uuid AND "restaurantId" = ${restaurantId}::uuid FOR UPDATE`;
  if (rows.length === 0) throw new AppError("NOT_FOUND", "Račun nije pronađen.");
}

export async function lockTableSession(tx: Tx, tableSessionId: string, restaurantId: string) {
  const rows = await tx.$queryRaw<{ id: string; status: string }[]>`
    SELECT id, status::text AS status FROM "TableSession"
    WHERE id = ${tableSessionId}::uuid AND "restaurantId" = ${restaurantId}::uuid FOR UPDATE`;
  if (rows.length === 0) throw new AppError("NOT_FOUND", "Posjeta nije pronađena.");
  return rows[0]!;
}

/** URL-safe random secret. */
export function randomToken(bytes = 24): string {
  return randomBytes(bytes).toString("base64url");
}

export function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export { slugify } from "@/lib/slug";

/** Public URL encoded in a table's QR code. Never hardcodes localhost – uses APP_BASE_URL. */
export function tableQrUrl(slug: string, qrToken: string): string {
  const base = (process.env.APP_BASE_URL ?? "http://localhost:3000").replace(/\/+$/, "");
  return `${base}/r/${slug}/table/${qrToken}`;
}
