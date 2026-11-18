// Reading dentists and their schedules from the database. Server only.
// Callers must check the login first (getStaff / requireAdmin).
import "server-only";
import { prisma } from "@/lib/prisma";
import { addDays, todayInClinic } from "@/lib/dates";
import { isoWeekday, workingIntervals, type Interval } from "./schedule";

/**
 * Weekly hours that still matter: not removed, and not ended before today.
 * Hours whose last day has passed are hidden, so nobody mistakes them for
 * current ones (they stay in the database and in the history).
 */
function currentShifts() {
  return {
    where: { archivedAt: null, OR: [{ validUntil: null }, { validUntil: { gte: todayInClinic() } }] },
    orderBy: [{ weekday: "asc" as const }, { startMinute: "asc" as const }, { validFrom: "asc" as const }],
    select: { id: true, weekday: true, startMinute: true, endMinute: true, validFrom: true, validUntil: true },
  };
}

/** Weekly hours that apply on at least one day from `first` to `last`. */
function shiftsBetween(first: Date, last: Date) {
  return {
    where: {
      archivedAt: null,
      validFrom: { lte: last },
      OR: [{ validUntil: null }, { validUntil: { gte: first } }],
    },
  };
}

/** All dentists that aren't deleted: active ones first, then by name. */
export async function listDentists() {
  return prisma.dentist.findMany({
    where: { archivedAt: null },
    orderBy: [{ active: "desc" }, { name: "asc" }],
    select: { id: true, name: true, color: true, active: true, shifts: currentShifts() },
  });
}

/** How many days of past leave/extra shifts the dentist page still shows. */
export const RECENT_PAST_DAYS = 30;

export async function getDentist(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  return prisma.dentist.findUnique({
    where: { id },
    include: {
      shifts: currentShifts(),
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
      shifts: { where: { ...shiftsBetween(date, date).where, weekday: isoWeekday(date) } },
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

export type WeekRosterDentist = {
  id: string;
  name: string;
  color: string;
  /** One entry per day of the week, Monday first */
  days: { intervals: Interval[]; onLeave: boolean }[];
};

/**
 * Who works on each of the 7 days starting `monday`: every active dentist
 * with their working times per day, after leave and extra shifts.
 */
export async function getWeekRoster(monday: Date): Promise<{ days: Date[]; dentists: WeekRosterDentist[] }> {
  return getRosterBetween(monday, 7);
}

/**
 * Who works on each of `count` days starting `first`, in one database
 * query: every active dentist with their working times per day (after
 * leave and extra shifts). Used by the week view and the slot search.
 */
export async function getRosterBetween(
  first: Date,
  count: number,
): Promise<{ days: Date[]; dentists: WeekRosterDentist[] }> {
  const days = Array.from({ length: count }, (_, i) => addDays(first, i));
  const monday = first;
  const sunday = days[days.length - 1];
  const dentists = await prisma.dentist.findMany({
    where: { archivedAt: null, active: true },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      color: true,
      shifts: shiftsBetween(monday, sunday),
      exceptions: {
        where: { archivedAt: null, startDate: { lte: sunday }, endDate: { gte: monday } },
      },
    },
  });
  return {
    days,
    dentists: dentists.map((d) => ({
      id: d.id,
      name: d.name,
      color: d.color,
      days: days.map((day) => ({
        intervals: workingIntervals(day, d.shifts, d.exceptions),
        onLeave: d.exceptions.some(
          (e) => e.kind === "LEAVE" && e.startDate.getTime() <= day.getTime() && day.getTime() <= e.endDate.getTime(),
        ),
      })),
    })),
  };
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
