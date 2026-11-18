// Which dentists can take an appointment at a given time, and which one to
// suggest. Pure calculations only (no database), so they are easy to test:
// see availability.test.ts.
//
// The rules (from PLAN.md), for one date and one start-end time:
//   - available:    working the whole time, free the whole time, allowed to
//                   do this treatment
//   - outsideHours: free and allowed, but not working then (can be booked
//                   after a warning)
//   - busy:         already has an appointment overlapping this time
//   - notAllowed:   doesn't do this treatment
// The suggestion is the best available dentist: the patient's usual dentist
// if possible, otherwise the one with the fewest bookings that day.

import { isWorkingDuring, type Interval } from "@/lib/dentists/schedule";

export type DentistCandidate = {
  id: string;
  name: string;
  color: string;
  /** When the dentist works on that date (after leave and extra shifts) */
  working: Interval[];
  /** Their other appointments that date (not cancelled or no-show) */
  busy: Interval[];
  /** Can do this booking type */
  allowed: boolean;
  /** How many appointments they already have that date */
  bookingsThatDay: number;
};

export type DentistStatus = "available" | "outsideHours" | "busy" | "notAllowed";

export type RankedDentist = {
  id: string;
  name: string;
  color: string;
  status: DentistStatus;
  /** The one the app suggests (at most one, always "available") */
  suggested: boolean;
  /** The patient's usual dentist */
  usual: boolean;
};

const ORDER: Record<DentistStatus, number> = { available: 0, outsideHours: 1, busy: 2, notAllowed: 3 };

function overlaps(a: Interval, b: Interval): boolean {
  return a.start < b.end && b.start < a.end;
}

export function dentistStatus(c: DentistCandidate, start: number, end: number): DentistStatus {
  if (!c.allowed) return "notAllowed";
  if (c.busy.some((b) => overlaps(b, { start, end }))) return "busy";
  if (!isWorkingDuring(c.working, start, end)) return "outsideHours";
  return "available";
}

/** Every dentist with their status for this time, best choices first. */
export function rankDentists(
  candidates: DentistCandidate[],
  start: number,
  end: number,
  usualDentistId: string | null,
): RankedDentist[] {
  const rows = candidates.map((c) => ({ c, status: dentistStatus(c, start, end), usual: c.id === usualDentistId }));
  rows.sort(
    (a, b) =>
      ORDER[a.status] - ORDER[b.status] ||
      Number(b.usual) - Number(a.usual) ||
      a.c.bookingsThatDay - b.c.bookingsThatDay ||
      a.c.name.localeCompare(b.c.name),
  );
  return rows.map((r, i) => ({
    id: r.c.id,
    name: r.c.name,
    color: r.c.color,
    status: r.status,
    usual: r.usual,
    suggested: i === 0 && r.status === "available",
  }));
}
