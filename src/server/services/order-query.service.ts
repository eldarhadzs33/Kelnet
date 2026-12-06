import "server-only";
import { addDays } from "date-fns";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/server/db";
import { notFound } from "@/lib/errors";
import type { StaffContext } from "@/server/authorization/context";
import { businessDayStart } from "@/lib/time";

export const orderListQuerySchema = z.object({
  status: z
    .enum(["ALL", "PENDING", "ACCEPTED", "IN_PREPARATION", "READY", "DELIVERED", "REJECTED", "CANCELLED"])
    .default("ALL"),
  table: z.coerce.number().int().min(1).max(999).optional(),
  from: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  to: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(5).max(100).default(20),
});
export type OrderListQuery = z.infer<typeof orderListQuerySchema>;

/** Paginated, filterable order list for the manager (tenant-scoped). */
export async function listOrders(ctx: StaffContext, q: OrderListQuery) {
  const where: Prisma.OrderWhereInput = { restaurantId: ctx.restaurantId };
  if (q.status !== "ALL") where.status = q.status;
  if (q.table) where.tableSession = { table: { number: q.table } };
  if (q.from || q.to) {
    where.createdAt = {
      ...(q.from ? { gte: businessDayStart(q.from) } : {}),
      ...(q.to ? { lt: addDays(businessDayStart(q.to), 1) } : {}),
    };
  }
  const [total, rows] = await Promise.all([
    db.order.count({ where }),
    db.order.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize,
      include: {
        tableSession: {
          select: { table: { select: { number: true, name: true } }, bill: { select: { status: true } } },
        },
        _count: { select: { items: true } },
      },
    }),
  ]);
  return {
    total,
    page: q.page,
    pageSize: q.pageSize,
    pages: Math.max(1, Math.ceil(total / q.pageSize)),
    rows: rows.map((o) => ({
      id: o.id,
      orderNumber: o.orderNumber,
      status: o.status,
      source: o.source,
      totalMinor: o.totalMinor,
      createdAt: o.createdAt,
      tableNumber: o.tableSession.table.number,
      itemCount: o._count.items,
      billStatus: o.tableSession.bill?.status ?? null,
    })),
  };
}

export async function getOrderDetail(ctx: StaffContext, id: string) {
  const order = await db.order.findFirst({
    where: { id, restaurantId: ctx.restaurantId },
    include: {
      items: { orderBy: { createdAt: "asc" } },
      statusHistory: { orderBy: { createdAt: "asc" } },
      tableSession: { select: { table: { select: { number: true, name: true } }, bill: true } },
    },
  });
  if (!order) throw notFound("Narudžba");
  return order;
}
