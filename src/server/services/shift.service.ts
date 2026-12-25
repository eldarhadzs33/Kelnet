import "server-only";
import { db, type Tx } from "@/server/db";
import { AppError, conflict, notFound } from "@/lib/errors";
import { audit } from "@/server/audit";
import { formatTime } from "@/lib/time";
import type { StaffContext } from "@/server/authorization/context";
import type { AssignmentInput, ShiftInput } from "@/features/shifts/schemas";
import { formatRange, isShiftActiveAt, rangesOverlap } from "@/features/shifts/domain";

/** Roles that can serve a table section. */
const SECTION_ROLES = ["WAITER", "MANAGER"] as const;
const MAX_SHIFTS = 12;

const assignmentInclude = {
  membership: { select: { id: true, role: true, active: true, user: { select: { name: true, active: true } } } },
} as const;

/** Everything the "Smjene i rejoni" screen needs. */
export async function listShiftsForManager(ctx: StaffContext) {
  const [shifts, staff, tables] = await Promise.all([
    db.shift.findMany({
      where: { restaurantId: ctx.restaurantId },
      orderBy: [{ sortOrder: "asc" }, { startTime: "asc" }],
      include: { assignments: { orderBy: { tableFrom: "asc" }, include: assignmentInclude } },
    }),
    db.restaurantMembership.findMany({
      where: { restaurantId: ctx.restaurantId, role: { in: [...SECTION_ROLES] }, active: true, user: { active: true } },
      orderBy: [{ role: "desc" }, { user: { name: "asc" } }],
      select: { id: true, role: true, user: { select: { name: true } } },
    }),
    db.table.findMany({
      where: { restaurantId: ctx.restaurantId, active: true },
      orderBy: { number: "asc" },
      select: { number: true },
    }),
  ]);
  const localTime = formatTime(new Date());
  return {
    shifts: shifts.map((s) => ({
      id: s.id,
      name: s.name,
      startTime: s.startTime,
      endTime: s.endTime,
      activeNow: isShiftActiveAt(s, localTime),
      assignments: s.assignments.map((a) => ({
        id: a.id,
        membershipId: a.membershipId,
        tableFrom: a.tableFrom,
        tableTo: a.tableTo,
        name: a.membership.user.name,
        role: a.membership.role,
        active: a.membership.active && a.membership.user.active,
      })),
    })),
    staff: staff.map((m) => ({ membershipId: m.id, name: m.user.name, role: m.role })),
    tableNumbers: tables.map((t) => t.number),
  };
}

async function getShift(ctx: StaffContext, id: string, client: Tx | typeof db = db) {
  const shift = await client.shift.findFirst({ where: { id, restaurantId: ctx.restaurantId } });
  if (!shift) throw notFound("Smjena");
  return shift;
}

export async function createShift(ctx: StaffContext, input: ShiftInput) {
  const count = await db.shift.count({ where: { restaurantId: ctx.restaurantId } });
  if (count >= MAX_SHIFTS) throw conflict(`Najviše ${MAX_SHIFTS} smjena po objektu.`);
  const shift = await db.shift.create({
    data: {
      restaurantId: ctx.restaurantId,
      name: input.name,
      startTime: input.startTime,
      endTime: input.endTime,
      sortOrder: count + 1,
    },
  });
  await audit({
    restaurantId: ctx.restaurantId,
    actorUserId: ctx.userId,
    action: "shift.create",
    entityType: "Shift",
    entityId: shift.id,
    metadata: { name: shift.name, from: shift.startTime, to: shift.endTime },
  });
  return { id: shift.id };
}

export async function updateShift(ctx: StaffContext, id: string, input: ShiftInput) {
  const shift = await getShift(ctx, id);
  await db.shift.update({
    where: { id },
    data: { name: input.name, startTime: input.startTime, endTime: input.endTime },
  });
  await audit({
    restaurantId: ctx.restaurantId,
    actorUserId: ctx.userId,
    action: "shift.update",
    entityType: "Shift",
    entityId: id,
    metadata: {
      name: input.name,
      before: `${shift.startTime}–${shift.endTime}`,
      after: `${input.startTime}–${input.endTime}`,
    },
  });
  return { id };
}

/** Deletes the shift and all of its table sections. */
export async function deleteShift(ctx: StaffContext, id: string) {
  const shift = await getShift(ctx, id);
  await db.shift.delete({ where: { id } });
  await audit({
    restaurantId: ctx.restaurantId,
    actorUserId: ctx.userId,
    action: "shift.delete",
    entityType: "Shift",
    entityId: id,
    metadata: { name: shift.name },
  });
  return { id };
}

/**
 * Checks a section before saving: the staff member works in this restaurant as a waiter or
 * manager, and the range does not overlap another section of the same shift.
 * Runs inside a transaction that locks the shift row, so two managers saving at the same
 * moment cannot create overlapping sections.
 */
async function checkAssignment(tx: Tx, ctx: StaffContext, shiftId: string, input: AssignmentInput, selfId?: string) {
  await tx.$queryRaw`SELECT id FROM "Shift" WHERE id = ${shiftId}::uuid FOR UPDATE`;
  const membership = await tx.restaurantMembership.findFirst({
    where: { id: input.membershipId, restaurantId: ctx.restaurantId },
    include: { user: { select: { name: true, active: true } } },
  });
  if (!membership) throw notFound("Zaposlenik");
  if (!SECTION_ROLES.includes(membership.role as (typeof SECTION_ROLES)[number])) {
    throw new AppError("VALIDATION", "Rejon se može dodijeliti samo konobaru ili menadžeru.");
  }
  if (!membership.active || !membership.user.active) {
    throw conflict(`${membership.user.name} ima deaktiviran nalog.`);
  }
  const others = await tx.shiftAssignment.findMany({
    where: { shiftId, restaurantId: ctx.restaurantId, ...(selfId ? { id: { not: selfId } } : {}) },
    include: assignmentInclude,
  });
  const clash = others.find((o) => rangesOverlap(o, input));
  if (clash) {
    throw conflict(
      `Stolovi ${formatRange(input)} se preklapaju s rejonom ${formatRange(clash)} (${clash.membership.user.name}) u ovoj smjeni.`,
    );
  }
  return membership;
}

export async function createAssignment(ctx: StaffContext, shiftId: string, input: AssignmentInput) {
  const shift = await getShift(ctx, shiftId);
  return db.$transaction(async (tx) => {
    const membership = await checkAssignment(tx, ctx, shiftId, input);
    const created = await tx.shiftAssignment.create({
      data: {
        restaurantId: ctx.restaurantId,
        shiftId,
        membershipId: input.membershipId,
        tableFrom: input.tableFrom,
        tableTo: input.tableTo,
      },
    });
    await audit(
      {
        restaurantId: ctx.restaurantId,
        actorUserId: ctx.userId,
        action: "shift.assign",
        entityType: "ShiftAssignment",
        entityId: created.id,
        metadata: { shift: shift.name, waiter: membership.user.name, tables: formatRange(input) },
      },
      tx,
    );
    return { id: created.id };
  });
}

async function getAssignment(ctx: StaffContext, id: string) {
  const assignment = await db.shiftAssignment.findFirst({
    where: { id, restaurantId: ctx.restaurantId },
    include: { shift: { select: { name: true } }, ...assignmentInclude },
  });
  if (!assignment) throw notFound("Rejon");
  return assignment;
}

export async function updateAssignment(ctx: StaffContext, id: string, input: AssignmentInput) {
  const before = await getAssignment(ctx, id);
  return db.$transaction(async (tx) => {
    const membership = await checkAssignment(tx, ctx, before.shiftId, input, id);
    await tx.shiftAssignment.update({
      where: { id },
      data: { membershipId: input.membershipId, tableFrom: input.tableFrom, tableTo: input.tableTo },
    });
    await audit(
      {
        restaurantId: ctx.restaurantId,
        actorUserId: ctx.userId,
        action: "shift.assignment_update",
        entityType: "ShiftAssignment",
        entityId: id,
        metadata: {
          shift: before.shift.name,
          before: `${before.membership.user.name} (${formatRange(before)})`,
          after: `${membership.user.name} (${formatRange(input)})`,
        },
      },
      tx,
    );
    return { id };
  });
}

export async function deleteAssignment(ctx: StaffContext, id: string) {
  const assignment = await getAssignment(ctx, id);
  await db.shiftAssignment.delete({ where: { id } });
  await audit({
    restaurantId: ctx.restaurantId,
    actorUserId: ctx.userId,
    action: "shift.unassign",
    entityType: "ShiftAssignment",
    entityId: id,
    metadata: {
      shift: assignment.shift.name,
      waiter: assignment.membership.user.name,
      tables: formatRange(assignment),
    },
  });
  return { id };
}

/**
 * Sections of the shifts that are on right now, for the waiter screen. Inactive staff are
 * skipped. Returns table number → names of the staff serving it, and which tables are the
 * caller's own.
 */
export async function getCurrentSections(ctx: StaffContext, now: Date = new Date()) {
  const localTime = formatTime(now);
  const shifts = await db.shift.findMany({
    where: { restaurantId: ctx.restaurantId },
    orderBy: [{ sortOrder: "asc" }, { startTime: "asc" }],
    include: {
      assignments: {
        where: { membership: { active: true, user: { active: true } } },
        include: { membership: { select: { userId: true, user: { select: { name: true } } } } },
      },
    },
  });
  const active = shifts.filter((s) => isShiftActiveAt(s, localTime));
  const assignments = active.flatMap((s) => s.assignments);
  return {
    /** Whether the restaurant uses shifts at all. */
    configured: shifts.length > 0,
    shiftNames: active.map((s) => `${s.name} (${s.startTime}–${s.endTime})`),
    assignments: assignments.map((a) => ({
      tableFrom: a.tableFrom,
      tableTo: a.tableTo,
      name: a.membership.user.name,
      mine: a.membership.userId === ctx.userId,
    })),
  };
}
