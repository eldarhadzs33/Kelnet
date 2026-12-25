import { describe, expect, it } from "vitest";
import { db } from "@/server/db";
import {
  createAssignment,
  createShift,
  deleteAssignment,
  deleteShift,
  getCurrentSections,
  listShiftsForManager,
  updateAssignment,
  updateShift,
} from "@/server/services/shift.service";
import { getWaiterOverview } from "@/server/services/waiter.service";
import { codeOf, staff } from "./helpers";

const membershipOf = (email: string) => db.restaurantMembership.findFirstOrThrow({ where: { user: { email } } });

/** A shift that is on right now (it covers the whole day except one minute). */
const allDay = { startTime: "00:00", endTime: "23:59" };

describe("shifts and table sections", () => {
  it("creates a shift, assigns tables 1–5 to a waiter, edits and removes the section", async () => {
    const m = await staff("manager@central.test");
    const waiter = await membershipOf("waiter@central.test");
    const shift = await createShift(m, { name: "Jutarnja", startTime: "07:00", endTime: "15:00" });

    const a = await createAssignment(m, shift.id, { membershipId: waiter.id, tableFrom: 1, tableTo: 5 });
    let list = await listShiftsForManager(m);
    let s = list.shifts.find((x) => x.id === shift.id)!;
    expect(s.assignments).toMatchObject([{ id: a.id, tableFrom: 1, tableTo: 5, name: "Kenan Mujić" }]);
    expect(list.staff.some((x) => x.membershipId === waiter.id)).toBe(true);

    await updateAssignment(m, a.id, { membershipId: waiter.id, tableFrom: 2, tableTo: 7 });
    list = await listShiftsForManager(m);
    s = list.shifts.find((x) => x.id === shift.id)!;
    expect(s.assignments[0]).toMatchObject({ tableFrom: 2, tableTo: 7 });

    await updateShift(m, shift.id, { name: "Jutarnja smjena", startTime: "06:00", endTime: "14:00" });
    await deleteAssignment(m, a.id);
    expect(await db.shiftAssignment.findUnique({ where: { id: a.id } })).toBeNull();
    expect(await db.auditLog.count({ where: { entityId: a.id, action: { startsWith: "shift." } } })).toBe(3);
    await deleteShift(m, shift.id);
  });

  it("refuses overlapping sections in the same shift, but allows them in another shift", async () => {
    const m = await staff("manager@central.test");
    const waiter = await membershipOf("waiter@central.test");
    const manager = await membershipOf("manager@central.test");
    const morning = await createShift(m, { name: "A", startTime: "07:00", endTime: "15:00" });
    const evening = await createShift(m, { name: "B", startTime: "15:00", endTime: "23:00" });

    await createAssignment(m, morning.id, { membershipId: waiter.id, tableFrom: 1, tableTo: 5 });
    expect(await codeOf(createAssignment(m, morning.id, { membershipId: manager.id, tableFrom: 5, tableTo: 8 }))).toBe(
      "CONFLICT",
    );
    const second = await createAssignment(m, morning.id, { membershipId: manager.id, tableFrom: 6, tableTo: 8 });
    // Growing a section into a neighbour is refused too.
    expect(await codeOf(updateAssignment(m, second.id, { membershipId: manager.id, tableFrom: 4, tableTo: 8 }))).toBe(
      "CONFLICT",
    );
    // Same tables in a different shift are fine.
    await createAssignment(m, evening.id, { membershipId: manager.id, tableFrom: 1, tableTo: 5 });

    await deleteShift(m, morning.id);
    await deleteShift(m, evening.id);
    expect(await db.shiftAssignment.count({ where: { shiftId: { in: [morning.id, evening.id] } } })).toBe(0);
  });

  it("only assigns active waiters or managers of the same restaurant", async () => {
    const m = await staff("manager@central.test");
    const shift = await createShift(m, { name: "C", startTime: "08:00", endTime: "16:00" });
    const kitchen = await membershipOf("kitchen@central.test");
    const otherRestaurant = await membershipOf("waiter@urban.test");
    expect(await codeOf(createAssignment(m, shift.id, { membershipId: kitchen.id, tableFrom: 1, tableTo: 2 }))).toBe(
      "VALIDATION",
    );
    expect(
      await codeOf(createAssignment(m, shift.id, { membershipId: otherRestaurant.id, tableFrom: 1, tableTo: 2 })),
    ).toBe("NOT_FOUND");
    await deleteShift(m, shift.id);
  });

  it("keeps each restaurant's shifts private", async () => {
    const m = await staff("manager@central.test");
    const urban = await staff("manager@urban.test");
    const shift = await createShift(m, { name: "Privatna", startTime: "09:00", endTime: "17:00" });
    expect((await listShiftsForManager(urban)).shifts.some((s) => s.id === shift.id)).toBe(false);
    expect(await codeOf(updateShift(urban, shift.id, { name: "X", startTime: "09:00", endTime: "17:00" }))).toBe(
      "NOT_FOUND",
    );
    expect(await codeOf(deleteShift(urban, shift.id))).toBe("NOT_FOUND");
    await deleteShift(m, shift.id);
  });

  it("shows a waiter only their own tables during the current shift; managers see all", async () => {
    const m = await staff("manager@central.test");
    const waiterCtx = await staff("waiter@central.test");
    const waiter = await membershipOf("waiter@central.test");
    const manager = await membershipOf("manager@central.test");
    const shift = await createShift(m, { name: "Cijeli dan", ...allDay });
    await createAssignment(m, shift.id, { membershipId: waiter.id, tableFrom: 1, tableTo: 3 });
    await createAssignment(m, shift.id, { membershipId: manager.id, tableFrom: 4, tableTo: 4 });

    const noon = new Date("2026-12-25T11:00:00Z"); // 12:00 in Sarajevo
    const sections = await getCurrentSections(waiterCtx, noon);
    expect(sections.configured).toBe(true);
    expect(sections.shiftNames).toEqual(["Cijeli dan (00:00–23:59)"]);

    const forWaiter = await getWaiterOverview(waiterCtx);
    expect(forWaiter.shift).toMatchObject({ onlyMine: true, myTables: "1–3" });
    expect(forWaiter.tables.map((t) => t.number)).toEqual([1, 2, 3]);
    expect(forWaiter.tables.every((t) => t.section.mine)).toBe(true);
    const myIds = new Set(forWaiter.tables.map((t) => t.id));
    expect(forWaiter.alerts.every((a) => myIds.has(a.tableId))).toBe(true);
    expect(forWaiter.counters.freeTables + forWaiter.counters.occupiedTables).toBe(3);

    const forManager = await getWaiterOverview(m);
    expect(forManager.shift.onlyMine).toBe(false);
    const allActive = await db.table.count({ where: { restaurantId: m.restaurantId, active: true } });
    expect(forManager.tables).toHaveLength(allActive);
    expect(forManager.tables.find((t) => t.number === 1)!.section).toEqual({ names: ["Kenan Mujić"], mine: false });
    expect(forManager.tables.find((t) => t.number === 4)!.section.mine).toBe(true);
    expect(forManager.tables.find((t) => t.number === 9)!.section).toEqual({ names: [], mine: false });

    await deleteShift(m, shift.id);
  });

  it("shows every table to the waiter when their shift is not on", async () => {
    const m = await staff("manager@central.test");
    const waiterCtx = await staff("waiter@central.test");
    const waiter = await membershipOf("waiter@central.test");
    // A one-minute shift that is almost never on: the waiter keeps the full view.
    const now = new Date();
    const local = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/Sarajevo",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).format(now);
    const startH = (Number(local.slice(0, 2)) + 12) % 24;
    const start = `${String(startH).padStart(2, "0")}:00`;
    const end = `${String(startH).padStart(2, "0")}:01`;
    const shift = await createShift(m, { name: "Druga smjena", startTime: start, endTime: end });
    await createAssignment(m, shift.id, { membershipId: waiter.id, tableFrom: 1, tableTo: 3 });

    const overview = await getWaiterOverview(waiterCtx);
    expect(overview.shift).toMatchObject({ configured: true, names: [], onlyMine: false, myTables: null });
    expect(overview.tables.length).toBeGreaterThan(3);
    await deleteShift(m, shift.id);
  });

  it("ignores shifts that are not on at the given time", async () => {
    const m = await staff("manager@central.test");
    const waiterCtx = await staff("waiter@central.test");
    const waiter = await membershipOf("waiter@central.test");
    const shift = await createShift(m, { name: "Noćna", startTime: "22:00", endTime: "06:00" });
    await createAssignment(m, shift.id, { membershipId: waiter.id, tableFrom: 1, tableTo: 2 });
    const noon = await getCurrentSections(waiterCtx, new Date("2026-12-25T11:00:00Z")); // 12:00 local
    const night = await getCurrentSections(waiterCtx, new Date("2026-12-25T00:30:00Z")); // 01:30 local
    expect(noon.assignments).toHaveLength(0);
    expect(night.assignments).toMatchObject([{ tableFrom: 1, tableTo: 2, mine: true }]);
    await deleteShift(m, shift.id);
  });
});
