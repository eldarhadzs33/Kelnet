import "server-only";
import QRCode from "qrcode";
import { db } from "@/server/db";
import { AppError, conflict, isForeignKeyViolation, isUniqueViolation, notFound } from "@/lib/errors";
import { audit } from "@/server/audit";
import type { StaffContext } from "@/server/authorization/context";
import type { TableInput } from "@/features/tables/schemas";
import { randomToken, tableQrUrl } from "./tenant";

export async function listTablesForManager(ctx: StaffContext) {
  const tables = await db.table.findMany({
    where: { restaurantId: ctx.restaurantId },
    orderBy: { number: "asc" },
    include: { sessions: { where: { status: "OPEN" }, select: { id: true } } },
  });
  return tables.map((t) => ({
    id: t.id,
    number: t.number,
    name: t.name,
    capacity: t.capacity,
    active: t.active,
    occupied: t.sessions.length > 0,
    qrUrl: tableQrUrl(ctx.restaurant.slug, t.qrToken),
    qrTokenRotatedAt: t.qrTokenRotatedAt,
  }));
}

export async function createTable(ctx: StaffContext, input: TableInput) {
  try {
    const table = await db.table.create({
      data: {
        restaurantId: ctx.restaurantId,
        number: input.number,
        name: input.name,
        capacity: input.capacity,
        active: input.active,
        qrToken: randomToken(18),
      },
    });
    await audit({
      restaurantId: ctx.restaurantId,
      actorUserId: ctx.userId,
      action: "table.create",
      entityType: "Table",
      entityId: table.id,
      metadata: { number: table.number },
    });
    return table;
  } catch (error) {
    if (isUniqueViolation(error)) throw new AppError("CONFLICT", `Sto broj ${input.number} već postoji.`);
    throw error;
  }
}

export async function updateTable(ctx: StaffContext, id: string, input: TableInput) {
  const table = await db.table.findFirst({ where: { id, restaurantId: ctx.restaurantId } });
  if (!table) throw notFound("Sto");
  if (!input.active && table.active) {
    const open = await db.tableSession.count({ where: { tableId: id, status: "OPEN" } });
    if (open > 0) throw new AppError("CONFLICT", "Sto ima otvorenu posjetu. Zatvorite je prije deaktivacije.");
  }
  try {
    return await db.table.update({
      where: { id },
      data: { number: input.number, name: input.name, capacity: input.capacity, active: input.active },
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw new AppError("CONFLICT", `Sto broj ${input.number} već postoji.`);
    throw error;
  }
}

/** Replace a (possibly leaked) QR token. Old printed codes stop working immediately. */
export async function rotateQrToken(ctx: StaffContext, id: string) {
  const table = await db.table.findFirst({ where: { id, restaurantId: ctx.restaurantId } });
  if (!table) throw notFound("Sto");
  const updated = await db.table.update({
    where: { id },
    data: { qrToken: randomToken(18), qrTokenRotatedAt: new Date() },
  });
  await audit({
    restaurantId: ctx.restaurantId,
    actorUserId: ctx.userId,
    action: "table.qr_rotated",
    entityType: "Table",
    entityId: id,
    metadata: { number: table.number },
  });
  return { id, qrUrl: tableQrUrl(ctx.restaurant.slug, updated.qrToken) };
}

export async function getTableQr(ctx: StaffContext, id: string) {
  const table = await db.table.findFirst({ where: { id, restaurantId: ctx.restaurantId } });
  if (!table) throw notFound("Sto");
  const url = tableQrUrl(ctx.restaurant.slug, table.qrToken);
  return { table, url };
}

export function qrPng(url: string, width = 1024): Promise<Buffer> {
  return QRCode.toBuffer(url, { type: "png", width, margin: 2, errorCorrectionLevel: "M" });
}

export function qrSvg(url: string): Promise<string> {
  return QRCode.toString(url, { type: "svg", margin: 1, errorCorrectionLevel: "M" });
}

export function qrDataUrl(url: string, width = 320): Promise<string> {
  return QRCode.toDataURL(url, { width, margin: 1, errorCorrectionLevel: "M" });
}

/** Printable QR cards (one table or all active tables) with inline SVG codes. */
export async function getPrintableCards(ctx: StaffContext, tableId?: string) {
  const [tables, settings] = await Promise.all([
    db.table.findMany({
      where: { restaurantId: ctx.restaurantId, ...(tableId ? { id: tableId } : { active: true }) },
      orderBy: { number: "asc" },
    }),
    db.restaurantSettings.findUnique({ where: { restaurantId: ctx.restaurantId } }),
  ]);
  if (tableId && tables.length === 0) throw notFound("Sto");
  const cards = await Promise.all(
    tables.map(async (t) => {
      const url = tableQrUrl(ctx.restaurant.slug, t.qrToken);
      return { id: t.id, number: t.number, name: t.name, url, svg: await qrSvg(url) };
    }),
  );
  return {
    restaurant: {
      name: ctx.restaurant.name,
      logoUrl: settings?.logoUrl ?? null,
      primaryColor: settings?.primaryColor ?? "#047857",
    },
    cards,
  };
}

/**
 * Permanently delete a table and its QR code. Only possible while no visit was ever recorded
 * at it: visits carry orders and bills. Used tables can be deactivated instead.
 */
export async function deleteTable(ctx: StaffContext, id: string) {
  const table = await db.table.findFirst({ where: { id, restaurantId: ctx.restaurantId } });
  if (!table) throw notFound("Sto");
  const message = `Sto ${table.number} ima historiju posjeta i ne može se trajno obrisati. Deaktivirajte ga umjesto toga.`;
  const visits = await db.tableSession.count({ where: { tableId: id, restaurantId: ctx.restaurantId } });
  if (visits > 0) throw conflict(message);
  try {
    await db.table.delete({ where: { id } });
  } catch (error) {
    if (isForeignKeyViolation(error)) throw conflict(message);
    throw error;
  }
  await audit({
    restaurantId: ctx.restaurantId,
    actorUserId: ctx.userId,
    action: "table.delete",
    entityType: "Table",
    entityId: id,
    metadata: { number: table.number, name: table.name },
  });
  return { id };
}
