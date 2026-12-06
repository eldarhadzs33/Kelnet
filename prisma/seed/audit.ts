/**
 * A short, believable audit history per demo restaurant, so the admin "Aktivnost" tab is not empty.
 * Idempotent: written only when the restaurant has no "restaurant.create" entry yet.
 */
import type { PrismaClient, Prisma } from "../../src/generated/prisma/client";

const DAY = 24 * 60 * 60_000;
const HOUR = 60 * 60_000;

export interface AuditEntry {
  /** Offset from now (negative = in the past), in ms. */
  at: number;
  actor: string | null;
  action: string;
  entityType: string;
  metadata?: Prisma.InputJsonValue;
}

export async function seedAuditTrail(prisma: PrismaClient, restaurantId: string, entries: AuditEntry[]) {
  const exists = await prisma.auditLog.count({ where: { restaurantId, action: "restaurant.create" } });
  if (exists > 0) return 0;
  const now = Date.now();
  await prisma.auditLog.createMany({
    data: entries.map((e) => ({
      restaurantId,
      actorUserId: e.actor,
      action: e.action,
      entityType: e.entityType,
      entityId: restaurantId,
      metadata: e.metadata,
      createdAt: new Date(now + e.at),
    })),
  });
  return entries.length;
}

export const ago = { days: (n: number) => -n * DAY, hours: (n: number) => -n * HOUR };
