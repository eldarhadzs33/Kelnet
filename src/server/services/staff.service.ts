import "server-only";
import { db } from "@/server/db";
import { AppError, isUniqueViolation, notFound } from "@/lib/errors";
import { audit } from "@/server/audit";
import { hashPassword } from "@/server/auth/password";
import type { StaffContext } from "@/server/authorization/context";
import type { CreateStaffInput, UpdateStaffInput } from "@/features/staff/schemas";

/** Staff of the manager's own restaurant only. */
export async function listStaff(ctx: StaffContext) {
  const memberships = await db.restaurantMembership.findMany({
    where: { restaurantId: ctx.restaurantId },
    orderBy: [{ active: "desc" }, { role: "asc" }, { createdAt: "asc" }],
    include: { user: { select: { id: true, name: true, email: true, phone: true, active: true, lastLoginAt: true } } },
  });
  return memberships.map((m) => ({
    membershipId: m.id,
    userId: m.user.id,
    name: m.user.name,
    email: m.user.email,
    phone: m.user.phone,
    role: m.role,
    active: m.active && m.user.active,
    lastLoginAt: m.user.lastLoginAt,
    isSelf: m.user.id === ctx.userId,
  }));
}

export async function createStaff(ctx: StaffContext, input: CreateStaffInput) {
  const passwordHash = await hashPassword(input.password);
  try {
    const user = await db.$transaction(async (tx) => {
      const u = await tx.user.create({
        data: { name: input.name, email: input.email, phone: input.phone || null, passwordHash },
      });
      await tx.restaurantMembership.create({
        data: { userId: u.id, restaurantId: ctx.restaurantId, role: input.role },
      });
      await audit(
        {
          restaurantId: ctx.restaurantId,
          actorUserId: ctx.userId,
          action: "staff.create",
          entityType: "User",
          entityId: u.id,
          metadata: { email: u.email, role: input.role },
        },
        tx,
      );
      return u;
    });
    return { id: user.id };
  } catch (error) {
    if (isUniqueViolation(error)) throw new AppError("CONFLICT", "Korisnik s ovim emailom već postoji.");
    throw error;
  }
}

async function getMembership(ctx: StaffContext, membershipId: string) {
  const membership = await db.restaurantMembership.findFirst({
    where: { id: membershipId, restaurantId: ctx.restaurantId },
    include: { user: true },
  });
  if (!membership) throw notFound("Zaposlenik");
  return membership;
}

export async function updateStaff(ctx: StaffContext, membershipId: string, input: UpdateStaffInput) {
  const membership = await getMembership(ctx, membershipId);
  const isSelf = membership.userId === ctx.userId;
  if (isSelf && (!input.active || input.role !== membership.role)) {
    throw new AppError("FORBIDDEN", "Ne možete promijeniti vlastitu ulogu niti deaktivirati vlastiti nalog.");
  }
  await db.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: membership.userId },
      data: { name: input.name, phone: input.phone || null },
    });
    await tx.restaurantMembership.update({
      where: { id: membership.id },
      data: { role: input.role, active: input.active },
    });
    if (membership.role !== input.role || membership.active !== input.active) {
      await audit(
        {
          restaurantId: ctx.restaurantId,
          actorUserId: ctx.userId,
          action: "staff.update",
          entityType: "User",
          entityId: membership.userId,
          metadata: {
            role: { from: membership.role, to: input.role },
            active: { from: membership.active, to: input.active },
          },
        },
        tx,
      );
    }
  });
  return { ok: true };
}

export async function resetStaffPassword(ctx: StaffContext, membershipId: string, password: string) {
  const membership = await getMembership(ctx, membershipId);
  await db.user.update({
    where: { id: membership.userId },
    data: { passwordHash: await hashPassword(password) },
  });
  await audit({
    restaurantId: ctx.restaurantId,
    actorUserId: ctx.userId,
    action: "staff.password_reset",
    entityType: "User",
    entityId: membership.userId,
  });
  return { ok: true };
}

/**
 * Permanently remove a staff member from this restaurant. If the account belongs to no other
 * restaurant it is deleted completely, so the email can be used again. Payments and audit
 * entries they made stay, but no longer show who made them.
 */
export async function deleteStaff(ctx: StaffContext, membershipId: string) {
  const membership = await getMembership(ctx, membershipId);
  if (membership.userId === ctx.userId) {
    throw new AppError("FORBIDDEN", "Ne možete obrisati vlastiti nalog.");
  }
  await db.$transaction(async (tx) => {
    await tx.restaurantMembership.delete({ where: { id: membership.id } });
    const remaining = await tx.restaurantMembership.count({ where: { userId: membership.userId } });
    const deleteUser = remaining === 0 && !membership.user.isSuperAdmin;
    if (deleteUser) await tx.user.delete({ where: { id: membership.userId } });
    await audit(
      {
        restaurantId: ctx.restaurantId,
        actorUserId: ctx.userId,
        action: "staff.delete",
        entityType: "User",
        entityId: membership.userId,
        metadata: { email: membership.user.email, role: membership.role, accountDeleted: deleteUser },
      },
      tx,
    );
  });
  return { id: membershipId };
}
