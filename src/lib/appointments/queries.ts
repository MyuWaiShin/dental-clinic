// Reading appointments from the database. Server only.
// Callers must check the login first (getStaff).
import "server-only";
import { prisma } from "@/lib/prisma";
import { addDays, clinicDateAndMinute, clinicMoment } from "@/lib/dates";
import { getRoster, getRosterBetween } from "@/lib/dentists/queries";
import type { Interval } from "@/lib/dentists/schedule";
import { findSlots, rankDentists, type DayCandidates, type DentistCandidate, type RankedDentist } from "./availability";

/** Appointments that block time (cancelled and no-show ones don't). */
export const ACTIVE_STATUSES = ["BOOKED", "ARRIVED", "IN_TREATMENT", "COMPLETED"] as const;

/** The exact moments a clinic day starts and ends. */
function dayBounds(date: Date) {
  return { gte: clinicMoment(date, 0), lt: clinicMoment(addDays(date, 1), 0) };
}

/** An appointment's start and end as minutes after midnight on its clinic day. */
export function minutesOf(a: { startsAt: Date; durationMinutes: number }): Interval {
  const start = clinicDateAndMinute(a.startsAt).minute;
  return { start, end: start + a.durationMinutes };
}

/**
 * Everything the day view needs: one column per dentist working that day
 * (plus any dentist who has appointments that day anyway), each with their
 * working hours and appointments. Cancelled appointments are left out.
 */
export async function getDay(date: Date) {
  const [roster, appointments] = await Promise.all([
    getRoster(date),
    prisma.appointment.findMany({
      where: { startsAt: dayBounds(date), status: { not: "CANCELLED" } },
      orderBy: { startsAt: "asc" },
      select: {
        id: true,
        dentistId: true,
        startsAt: true,
        durationMinutes: true,
        status: true,
        outsideHours: true,
        updatedAt: true,
        patient: {
          select: {
            id: true,
            fullName: true,
            patientNumber: true,
            _count: { select: { medicalAlerts: { where: { archivedAt: null } } } },
          },
        },
        bookingType: { select: { name: true, color: true } },
        dentist: { select: { id: true, name: true, color: true } },
      },
    }),
  ]);

  const columns = roster
    .filter((r) => r.intervals.length > 0 || appointments.some((a) => a.dentistId === r.id))
    .map((r) => ({ id: r.id, name: r.name, color: r.color, working: r.intervals, onLeave: r.onLeave }));
  // A dentist with appointments who is no longer on the roster (e.g. made inactive).
  for (const a of appointments) {
    if (!columns.some((c) => c.id === a.dentistId)) {
      columns.push({ id: a.dentist.id, name: a.dentist.name, color: a.dentist.color, working: [], onLeave: false });
    }
  }
  return { columns, appointments: appointments.map((a) => ({ ...a, ...minutesOf(a) })) };
}

export type DayAppointment = Awaited<ReturnType<typeof getDay>>["appointments"][number];

/** Booking types that can be booked now: active and not deleted. */
export async function listBookableTypes() {
  return prisma.bookingType.findMany({
    where: { archivedAt: null, active: true },
    orderBy: { name: "asc" },
    select: { id: true, name: true, color: true, durationMinutes: true, priceKind: true, priceMin: true, priceMax: true },
  });
}

/** A patient as shown on the booking form, with their medical alerts. */
export async function getPatientForBooking(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  return prisma.patient.findFirst({
    where: { id, archivedAt: null },
    select: {
      id: true,
      fullName: true,
      patientNumber: true,
      phone: true,
      medicalAlerts: { where: { archivedAt: null }, select: { kind: true, details: true }, orderBy: { createdAt: "asc" } },
    },
  });
}

/**
 * Every active dentist, ranked for one appointment: available ones first,
 * the suggested one marked. See availability.ts for the rules.
 * `exceptAppointmentId` leaves out an appointment being moved (Step 5b).
 */
export async function rankDentistsFor(opts: {
  date: Date;
  start: number;
  end: number;
  bookingTypeId: string;
  patientId: string | null;
  exceptAppointmentId?: string;
}): Promise<RankedDentist[]> {
  const [roster, bookingType, sameDay, usual] = await Promise.all([
    getRoster(opts.date),
    prisma.bookingType.findUnique({
      where: { id: opts.bookingTypeId },
      select: { restricted: true, dentists: { where: { archivedAt: null }, select: { dentistId: true } } },
    }),
    prisma.appointment.findMany({
      where: {
        startsAt: dayBounds(opts.date),
        status: { in: [...ACTIVE_STATUSES] },
        id: opts.exceptAppointmentId ? { not: opts.exceptAppointmentId } : undefined,
      },
      select: { dentistId: true, startsAt: true, durationMinutes: true },
    }),
    // The patient's usual dentist: the one from their most recent appointment.
    opts.patientId
      ? prisma.appointment.findFirst({
          where: { patientId: opts.patientId, status: { in: [...ACTIVE_STATUSES] } },
          orderBy: { startsAt: "desc" },
          select: { dentistId: true },
        })
      : null,
  ]);
  const allowedIds = bookingType?.restricted ? new Set(bookingType.dentists.map((d) => d.dentistId)) : null;

  const candidates: DentistCandidate[] = roster.map((r) => {
    const mine = sameDay.filter((a) => a.dentistId === r.id);
    return {
      id: r.id,
      name: r.name,
      color: r.color,
      working: r.intervals,
      busy: mine.map(minutesOf),
      allowed: bookingType !== null && (allowedIds === null || allowedIds.has(r.id)),
      bookingsThatDay: mine.length,
    };
  });
  return rankDentists(candidates, opts.start, opts.end, usual?.dentistId ?? null);
}

/** One appointment with everything its page shows. */
export async function getAppointment(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  return prisma.appointment.findUnique({
    where: { id },
    include: {
      patient: {
        select: {
          id: true,
          fullName: true,
          patientNumber: true,
          phone: true,
          medicalAlerts: { where: { archivedAt: null }, select: { id: true, kind: true, details: true } },
        },
      },
      dentist: { select: { id: true, name: true, color: true } },
      bookingType: { select: { id: true, name: true, color: true } },
    },
  });
}

/** The changes to one appointment, newest first (from the audit log). */
export async function getAppointmentHistory(id: string) {
  return prisma.auditLog.findMany({
    where: { entity: "appointments", entityId: id },
    orderBy: { at: "desc" },
    take: 30,
  });
}

/** A patient's appointments (all, including cancelled), newest first, for their page. */
export async function getPatientAppointments(patientId: string) {
  const rows = await prisma.appointment.findMany({
    where: { patientId },
    orderBy: { startsAt: "desc" },
    take: 100,
    select: {
      id: true,
      startsAt: true,
      durationMinutes: true,
      status: true,
      dentist: { select: { name: true, color: true } },
      bookingType: { select: { name: true, color: true } },
    },
  });
  return rows.map((a) => ({ ...a, ...minutesOf(a), date: clinicDateAndMinute(a.startsAt).date }));
}

/**
 * A dentist's appointments that still need them (Booked, Arrived, In
 * treatment) from `from` (a clinic date), up to and including `to` if
 * given. Used to warn before leave, removing hours, or making them inactive.
 */
export async function dentistAppointmentsBetween(dentistId: string, from: Date, to?: Date) {
  const rows = await prisma.appointment.findMany({
    where: {
      dentistId,
      status: { in: ["BOOKED", "ARRIVED", "IN_TREATMENT"] },
      startsAt: { gte: clinicMoment(from, 0), ...(to ? { lt: clinicMoment(addDays(to, 1), 0) } : {}) },
    },
    orderBy: { startsAt: "asc" },
    select: { id: true, startsAt: true, durationMinutes: true, patient: { select: { fullName: true } } },
  });
  return rows.map((a) => ({ ...a, ...minutesOf(a), date: clinicDateAndMinute(a.startsAt).date }));
}

/**
 * Appointments still to come between two clinic dates (both included), for
 * the "Booked this week" list on the Patients page: soonest first, with the
 * patient's phone, so the front desk can call them.
 */
export async function appointmentsBetween(from: Date, to: Date) {
  const rows = await prisma.appointment.findMany({
    where: {
      startsAt: { gte: clinicMoment(from, 0), lt: clinicMoment(addDays(to, 1), 0) },
      status: { in: ["BOOKED", "ARRIVED", "IN_TREATMENT"] },
      patient: { archivedAt: null },
    },
    orderBy: { startsAt: "asc" },
    select: {
      id: true,
      startsAt: true,
      durationMinutes: true,
      status: true,
      patient: {
        select: {
          id: true,
          fullName: true,
          patientNumber: true,
          phone: true,
          _count: { select: { medicalAlerts: { where: { archivedAt: null } } } },
        },
      },
      dentist: { select: { name: true, color: true } },
      bookingType: { select: { name: true, color: true } },
    },
  });
  return rows.map((a) => ({ ...a, ...minutesOf(a), date: clinicDateAndMinute(a.startsAt).date }));
}

/**
 * How many appointments each dentist has on each day of the week starting
 * `monday` (cancelled and no-show ones don't count), as
 * { "dentistId|dayTime": count }, for the Calendar's week view.
 */
export async function bookedCountsForWeek(monday: Date): Promise<Record<string, number>> {
  const rows = await prisma.appointment.findMany({
    where: { startsAt: { gte: clinicMoment(monday, 0), lt: clinicMoment(addDays(monday, 7), 0) }, status: { in: [...ACTIVE_STATUSES] } },
    select: { dentistId: true, startsAt: true },
  });
  const counts: Record<string, number> = {};
  for (const r of rows) {
    const key = `${r.dentistId}|${clinicDateAndMinute(r.startsAt).date.getTime()}`;
    counts[key] = (counts[key] ?? 0) + 1;
  }
  return counts;
}

/**
 * "Find next available slot": the earliest free times for a booking type,
 * from `from` (a clinic date) up to `days` days ahead, for any dentist or
 * one. Times already passed today are skipped. See findSlots for the rules.
 */
export async function findNextSlots(opts: {
  from: Date;
  bookingTypeId: string;
  dentistId?: string;
  patientId?: string | null;
  exceptAppointmentId?: string;
  days?: number;
  limit?: number;
}) {
  const days = opts.days ?? 60;
  const type = await prisma.bookingType.findUnique({
    where: { id: opts.bookingTypeId },
    select: { durationMinutes: true, restricted: true, dentists: { where: { archivedAt: null }, select: { dentistId: true } } },
  });
  if (!type) return [];
  const last = addDays(opts.from, days - 1);
  const [roster, appointments] = await Promise.all([
    getRosterBetween(opts.from, days),
    prisma.appointment.findMany({
      where: {
        startsAt: { gte: clinicMoment(opts.from, 0), lt: clinicMoment(addDays(last, 1), 0) },
        status: { in: [...ACTIVE_STATUSES] },
        id: opts.exceptAppointmentId ? { not: opts.exceptAppointmentId } : undefined,
      },
      select: { dentistId: true, patientId: true, startsAt: true, durationMinutes: true },
    }),
  ]);
  const allowedIds = type.restricted ? new Set(type.dentists.map((d) => d.dentistId)) : null;

  // Appointments by day: what each dentist has, and what the patient has.
  const byDay = new Map<number, typeof appointments>();
  for (const a of appointments) {
    const key = clinicDateAndMinute(a.startsAt).date.getTime();
    byDay.set(key, [...(byDay.get(key) ?? []), a]);
  }

  const dayList: DayCandidates[] = roster.days.map((date, i) => {
    const today = byDay.get(date.getTime()) ?? [];
    return {
      date,
      patientBusy: opts.patientId ? today.filter((a) => a.patientId === opts.patientId).map(minutesOf) : [],
      candidates: roster.dentists.map((d) => {
        const mine = today.filter((a) => a.dentistId === d.id);
        return {
          id: d.id,
          name: d.name,
          color: d.color,
          working: d.days[i].intervals,
          busy: mine.map(minutesOf),
          allowed: allowedIds === null || allowedIds.has(d.id),
          bookingsThatDay: mine.length,
        };
      }),
    };
  });

  const now = clinicDateAndMinute(new Date());
  return findSlots(dayList, type.durationMinutes, {
    dentistId: opts.dentistId,
    earliest: now,
    limit: opts.limit ?? 5,
  });
}

/** Active dentists (not deleted), A–Z, for choices on the booking form. */
export async function listActiveDentists() {
  return prisma.dentist.findMany({
    where: { archivedAt: null, active: true },
    orderBy: { name: "asc" },
    select: { id: true, name: true, color: true },
  });
}
