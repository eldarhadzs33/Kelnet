import { randomUUID } from "node:crypto";
import { db } from "@/server/db";
import type { AdminContext, StaffContext } from "@/server/authorization/context";
import { joinTable, requireCustomer, type CustomerContext } from "@/server/services/customer-session.service";
import { AppError } from "@/lib/errors";

/** Build the same tenant context the request pipeline derives from a session (membership → restaurant). */
export async function staff(email: string): Promise<StaffContext> {
  const user = await db.user.findUniqueOrThrow({
    where: { email },
    include: {
      memberships: {
        where: { active: true },
        take: 1,
        include: {
          restaurant: { select: { id: true, name: true, slug: true, modules: { where: { enabled: true } } } },
        },
      },
    },
  });
  const m = user.memberships[0]!;
  const { modules, ...restaurant } = m.restaurant;
  if (m.role === "SUPER_ADMIN") throw new Error("not a staff account");
  return {
    kind: "staff",
    userId: user.id,
    name: user.name,
    email: user.email,
    role: m.role,
    restaurantId: m.restaurantId,
    restaurant,
    modules: new Set(modules.map((x) => x.module)),
  };
}

export async function admin(): Promise<AdminContext> {
  const u = await db.user.findUniqueOrThrow({ where: { email: "admin@smartorder.test" } });
  return { kind: "admin", userId: u.id, name: u.name, email: u.email, role: "SUPER_ADMIN" };
}

export async function product(restaurantSlug: string, slug: string) {
  return db.product.findFirstOrThrow({ where: { slug, restaurant: { slug: restaurantSlug } } });
}

export async function table(restaurantSlug: string, number: number) {
  return db.table.findFirstOrThrow({ where: { number, restaurant: { slug: restaurantSlug } } });
}

/** A guest scans the table's QR code: returns the cookie token and the resolved customer context. */
export async function guest(
  restaurantSlug: string,
  tableNumber: number,
): Promise<{ token: string; customer: CustomerContext }> {
  const t = await table(restaurantSlug, tableNumber);
  const joined = await joinTable({ slug: restaurantSlug, qrToken: t.qrToken, ip: `test-${randomUUID()}` });
  if (joined.status !== "JOINED") throw new Error(`join failed: ${joined.status}`);
  return { token: joined.token, customer: await requireCustomer(restaurantSlug, joined.token) };
}

export const line = (productId: string, quantity = 1, note?: string) => ({ productId, quantity, note });
export const key = () => randomUUID();

/** Error code of a rejected promise (or "OK"). */
export async function codeOf(p: Promise<unknown>): Promise<string> {
  try {
    await p;
    return "OK";
  } catch (e) {
    return e instanceof AppError ? e.code : `UNEXPECTED: ${String(e)}`;
  }
}

export async function billOf(tableSessionId: string) {
  return db.bill.findUniqueOrThrow({ where: { tableSessionId } });
}
