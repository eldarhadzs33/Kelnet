import "server-only";
import { addDays, addWeeks } from "date-fns";
import { db } from "@/server/db";
import type { StaffContext } from "@/server/authorization/context";
import { BILLABLE_ORDER_STATUSES } from "@/features/orders/domain";
import { BUSINESS_TZ, businessDayKey, businessDaysAgo, startOfBusinessDay, startOfBusinessWeek } from "@/lib/time";

/**
 * Manager analytics. Realised revenue counts ONLY paid bills (Bill.status = PAID).
 * Open orders are reported separately and never mixed into revenue.
 */
export async function getManagerOverview(ctx: StaffContext) {
  const restaurantId = ctx.restaurantId;
  const today = startOfBusinessDay();
  const since30 = businessDaysAgo(29);

  const [todayBills, todayOrders, activeTables, openOrders, recentOrders] = await Promise.all([
    db.bill.aggregate({
      where: { restaurantId, status: "PAID", paidAt: { gte: today } },
      _sum: { totalMinor: true },
      _count: { _all: true },
    }),
    db.order.count({
      where: {
        restaurantId,
        status: "DELIVERED",
        tableSession: { bill: { status: "PAID", paidAt: { gte: today } } },
      },
    }),
    db.tableSession.count({ where: { restaurantId, status: "OPEN" } }),
    db.order.findMany({
      where: {
        restaurantId,
        tableSession: { status: "OPEN" },
        status: { in: [...BILLABLE_ORDER_STATUSES, "PENDING"] },
      },
      select: { status: true, totalMinor: true },
    }),
    db.order.findMany({
      where: { restaurantId },
      orderBy: { createdAt: "desc" },
      take: 8,
      select: {
        id: true,
        orderNumber: true,
        status: true,
        totalMinor: true,
        createdAt: true,
        source: true,
        tableSession: { select: { table: { select: { number: true } } } },
        _count: { select: { items: true } },
      },
    }),
  ]);

  const revenueToday = todayBills._sum.totalMinor ?? 0;
  const billsToday = todayBills._count._all;
  const [trend, payments, topProducts] = await Promise.all([
    getDailyTrend(restaurantId, since30, 30),
    getPaymentSplit(restaurantId, since30),
    getTopProducts(restaurantId, since30, 6),
  ]);

  return {
    today: {
      revenueMinor: revenueToday,
      paidBills: billsToday,
      completedOrders: todayOrders,
      averageBillMinor: billsToday > 0 ? Math.round(revenueToday / billsToday) : 0,
    },
    live: {
      activeTables,
      openOrderValueMinor: openOrders.filter((o) => o.status !== "PENDING").reduce((s, o) => s + o.totalMinor, 0),
      pendingOrders: openOrders.filter((o) => o.status === "PENDING").length,
    },
    trend,
    payments,
    topProducts,
    recentOrders: recentOrders.map((o) => ({
      id: o.id,
      orderNumber: o.orderNumber,
      status: o.status,
      totalMinor: o.totalMinor,
      createdAt: o.createdAt,
      source: o.source,
      tableNumber: o.tableSession.table.number,
      itemCount: o._count.items,
    })),
  };
}

export async function getDailyTrend(restaurantId: string, since: Date, days: number) {
  const rows = await db.$queryRaw<{ day: string; revenue: bigint; bills: bigint }[]>`
    SELECT to_char(date_trunc('day', "paidAt" AT TIME ZONE ${BUSINESS_TZ}), 'YYYY-MM-DD') AS day,
           COALESCE(SUM("totalMinor"), 0)::bigint AS revenue,
           COUNT(*)::bigint AS bills
    FROM "Bill"
    WHERE "restaurantId" = ${restaurantId}::uuid AND status = 'PAID' AND "paidAt" >= ${since}
    GROUP BY 1 ORDER BY 1`;
  const byDay = new Map(rows.map((r) => [r.day, r]));
  return Array.from({ length: days }, (_, i) => {
    const date = addDays(since, i);
    const key = businessDayKey(date);
    const row = byDay.get(key);
    return { day: key, revenueMinor: Number(row?.revenue ?? 0), bills: Number(row?.bills ?? 0) };
  });
}

export async function getWeeklyTrend(restaurantId: string, weeks = 12) {
  const since = startOfBusinessWeek(addWeeks(new Date(), -(weeks - 1)));
  const rows = await db.$queryRaw<{ week: string; revenue: bigint; bills: bigint }[]>`
    SELECT to_char(date_trunc('week', "paidAt" AT TIME ZONE ${BUSINESS_TZ}), 'YYYY-MM-DD') AS week,
           COALESCE(SUM("totalMinor"), 0)::bigint AS revenue,
           COUNT(*)::bigint AS bills
    FROM "Bill"
    WHERE "restaurantId" = ${restaurantId}::uuid AND status = 'PAID' AND "paidAt" >= ${since}
    GROUP BY 1 ORDER BY 1`;
  const byWeek = new Map(rows.map((r) => [r.week, r]));
  const monday = startOfBusinessWeek(since);
  const all = Array.from({ length: weeks }, (_, i) => {
    const key = businessDayKey(addWeeks(monday, i));
    const row = byWeek.get(key);
    return { week: key, revenueMinor: Number(row?.revenue ?? 0), bills: Number(row?.bills ?? 0) };
  });
  // Skip the weeks before the restaurant's first paid bill, but always show at least 4.
  const first = all.findIndex((w) => w.bills > 0);
  return first <= 0 ? all : all.slice(Math.min(first, weeks - 4));
}

export async function getPaymentSplit(restaurantId: string, since: Date) {
  const rows = await db.payment.groupBy({
    by: ["method"],
    where: { restaurantId, createdAt: { gte: since } },
    _sum: { amountMinor: true },
    _count: { _all: true },
  });
  return (["CASH", "CARD"] as const).map((method) => {
    const row = rows.find((r) => r.method === method);
    return { method, amountMinor: row?._sum.amountMinor ?? 0, count: row?._count._all ?? 0 };
  });
}

export async function getTopProducts(restaurantId: string, since: Date, take = 8) {
  const rows = await db.orderItem.groupBy({
    by: ["productId", "productName"],
    where: {
      restaurantId,
      status: "DELIVERED",
      order: { status: "DELIVERED", tableSession: { bill: { status: "PAID", paidAt: { gte: since } } } },
    },
    _sum: { quantity: true, lineTotalMinor: true },
    orderBy: { _sum: { quantity: "desc" } },
    take,
  });
  return rows.map((r) => ({
    productId: r.productId,
    name: r.productName,
    quantity: r._sum.quantity ?? 0,
    revenueMinor: r._sum.lineTotalMinor ?? 0,
  }));
}

export async function getHourlyDistribution(restaurantId: string, since: Date) {
  const rows = await db.$queryRaw<{ hour: number; orders: bigint }[]>`
    SELECT EXTRACT(HOUR FROM o."createdAt" AT TIME ZONE ${BUSINESS_TZ})::int AS hour, COUNT(*)::bigint AS orders
    FROM "Order" o
    WHERE o."restaurantId" = ${restaurantId}::uuid AND o.status = 'DELIVERED' AND o."createdAt" >= ${since}
    GROUP BY 1 ORDER BY 1`;
  return Array.from({ length: 24 }, (_, hour) => ({
    hour,
    orders: Number(rows.find((r) => r.hour === hour)?.orders ?? 0),
  })).filter((h) => h.hour >= 6);
}

/** Full analytics page (30 days + 12 weeks). */
export async function getManagerAnalytics(ctx: StaffContext, days = 30) {
  const since = businessDaysAgo(days - 1);
  const [daily, weekly, payments, topProducts, hourly, totals, cancelled] = await Promise.all([
    getDailyTrend(ctx.restaurantId, since, days),
    getWeeklyTrend(ctx.restaurantId, 12),
    getPaymentSplit(ctx.restaurantId, since),
    getTopProducts(ctx.restaurantId, since, 10),
    getHourlyDistribution(ctx.restaurantId, since),
    db.bill.aggregate({
      where: { restaurantId: ctx.restaurantId, status: "PAID", paidAt: { gte: since } },
      _sum: { totalMinor: true },
      _count: { _all: true },
    }),
    db.order.count({
      where: { restaurantId: ctx.restaurantId, status: { in: ["REJECTED", "CANCELLED"] }, createdAt: { gte: since } },
    }),
  ]);
  const revenue = totals._sum.totalMinor ?? 0;
  const bills = totals._count._all;
  const completedOrders = await db.order.count({
    where: {
      restaurantId: ctx.restaurantId,
      status: "DELIVERED",
      tableSession: { bill: { status: "PAID", paidAt: { gte: since } } },
    },
  });
  return {
    days,
    totals: {
      revenueMinor: revenue,
      bills,
      completedOrders,
      averageBillMinor: bills ? Math.round(revenue / bills) : 0,
      rejectedOrCancelled: cancelled,
    },
    daily,
    weekly,
    payments,
    topProducts,
    hourly,
  };
}
