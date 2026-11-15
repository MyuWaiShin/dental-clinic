// Reading dentists and their schedules from the database. Server only.
// Callers must check the login first (getStaff / requireAdmin).
import "server-only";
import { prisma } from "@/lib/prisma";
import { addDays, todayInClinic } from "@/lib/dates";
import { isoWeekday, workingIntervals, type Interval } from "./schedule";

const activeShifts = {
  where: { archivedAt: null },
  orderBy: [{ weekday: "asc" as const }, { startMinute: "asc" as const }],
  select: { id: true, weekday: true, startMinute: true, endMinute: true },
};

/** All dentists that aren't deleted: active ones first, then by name. */
export async function listDentists() {
  return prisma.dentist.findMany({
    where: { archivedAt: null },
    orderBy: [{ active: "desc" }, { name: "asc" }],
    select: { id: true, name: true, color: true, active: true, shifts: activeShifts },
  });
}

/** How many days of past leave/extra shifts the dentist page still shows. */
export const RECENT_PAST_DAYS = 30;

export async function getDentist(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  return prisma.dentist.findUnique({
    where: { id },
    include: {
      shifts: activeShifts,
      exceptions: {
        where: { archivedAt: null, endDate: { gte: addDays(todayInClinic(), -RECENT_PAST_DAYS) } },
        orderBy: [{ startDate: "asc" }, { startMinute: "asc" }],
      },
    },
  });
}

export type RosterEntry = {
  id: string;
  name: string;
  color: string;
  intervals: Interval[];
  /** Has leave covering this date (all or part of the day) */
  onLeave: boolean;
  leaveNotes: string[];
};

/**
 * Who works on one date, and when: every active dentist with their working
 * times after leave and extra shifts. The calendar (Step 5) uses this too.
 */
export async function getRoster(date: Date): Promise<RosterEntry[]> {
  const dentists = await prisma.dentist.findMany({
    where: { archivedAt: null, active: true },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      color: true,
      shifts: { where: { archivedAt: null, weekday: isoWeekday(date) } },
      exceptions: {
        where: { archivedAt: null, startDate: { lte: date }, endDate: { gte: date } },
      },
    },
  });
  return dentists.map((d) => {
    const leave = d.exceptions.filter((e) => e.kind === "LEAVE");
    return {
      id: d.id,
      name: d.name,
      color: d.color,
      intervals: workingIntervals(date, d.shifts, d.exceptions),
      onLeave: leave.length > 0,
      leaveNotes: leave.map((e) => e.note).filter((n): n is string => !!n),
    };
  });
}

/** The last changes to a dentist, their shifts and their leave, newest first. */
export async function getDentistHistory(dentistId: string) {
  // Include removed shifts and leave too, so their history still shows, and
  // return them so each history line can say which hours or dates it was.
  const [shifts, exceptions] = await Promise.all([
    prisma.dentistShift.findMany({ where: { dentistId } }),
    prisma.dentistException.findMany({ where: { dentistId } }),
  ]);
  const entries = await prisma.auditLog.findMany({
    where: {
      OR: [
        { entity: "dentists", entityId: dentistId },
        { entity: "dentist_shifts", entityId: { in: shifts.map((s) => s.id) } },
        { entity: "dentist_exceptions", entityId: { in: exceptions.map((e) => e.id) } },
      ],
    },
    orderBy: { at: "desc" },
    take: 20,
  });
  return {
    entries,
    shifts: new Map(shifts.map((s) => [s.id, s])),
    exceptions: new Map(exceptions.map((e) => [e.id, e])),
  };
}

/** For the admin: deleted dentists, most recent first, with who deleted them. */
export async function listDeletedDentists() {
  const dentists = await prisma.dentist.findMany({
    where: { archivedAt: { not: null } },
    orderBy: { archivedAt: "desc" },
    take: 200,
    select: { id: true, name: true, color: true, archivedAt: true },
  });
  const logs = await prisma.auditLog.findMany({
    where: { entity: "dentists", action: "ARCHIVE", entityId: { in: dentists.map((d) => d.id) } },
    orderBy: { at: "desc" },
    select: { entityId: true, actorName: true },
  });
  const deletedBy = new Map<string, string>();
  for (const log of logs) if (!deletedBy.has(log.entityId)) deletedBy.set(log.entityId, log.actorName);
  return dentists.map((d) => ({ ...d, deletedBy: deletedBy.get(d.id) ?? "—" }));
}
