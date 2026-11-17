// Working out when a dentist is working on a given date.
//
// Pure calculations only (no database), so they are easy to test:
// see schedule.test.ts. Run the tests with `npm test`.
//
// Times of day are minutes after midnight in clinic time: 9:00 = 540.
// Dates are calendar dates stored as UTC midnight (see src/lib/dates.ts).
//
// The rule for one date:
//   1. Start with the weekly shifts for that weekday, plus any extra shifts.
//   2. Take away leave. Leave always wins: a dentist on leave is never
//      offered for bookings, even if an extra shift was also entered.

export type Interval = { start: number; end: number };

export type WeeklyShift = {
  weekday: number;
  startMinute: number;
  endMinute: number;
  /** First day these hours apply (missing = always applied) */
  validFrom?: Date;
  /** Last day these hours apply (null or missing = no end date) */
  validUntil?: Date | null;
};

/** Do these weekly hours apply on this date (first and last day included)? */
export function shiftAppliesOn(shift: WeeklyShift, date: Date): boolean {
  const t = date.getTime();
  if (shift.validFrom && shift.validFrom.getTime() > t) return false;
  if (shift.validUntil && shift.validUntil.getTime() < t) return false;
  return true;
}

export type ScheduleException = {
  kind: "LEAVE" | "EXTRA_SHIFT";
  startDate: Date;
  endDate: Date;
  /** null for whole days */
  startMinute: number | null;
  endMinute: number | null;
};

export const MINUTES_PER_DAY = 1440;

/** 1 = Monday … 7 = Sunday, for a calendar date stored as UTC midnight. */
export function isoWeekday(date: Date): number {
  const day = date.getUTCDay(); // 0 = Sunday
  return day === 0 ? 7 : day;
}

/** The Monday of the week that contains `date` (calendar dates, UTC midnight). */
export function startOfWeek(date: Date): Date {
  const back = isoWeekday(date) - 1;
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() - back));
}

/** Default hours shown on the calendar when nobody works that week. */
export const DEFAULT_CALENDAR_HOURS: Interval = { start: 8 * 60, end: 18 * 60 };

/**
 * Which part of the day the calendar should show: from the earliest start
 * to the latest end, widened to whole hours, and never less than the default.
 */
export function calendarHourRange(intervals: Interval[]): Interval {
  if (intervals.length === 0) return { ...DEFAULT_CALENDAR_HOURS };
  const first = Math.min(...intervals.map((i) => i.start));
  const last = Math.max(...intervals.map((i) => i.end));
  return {
    start: Math.min(Math.floor(first / 60) * 60, DEFAULT_CALENDAR_HOURS.start),
    end: Math.max(Math.ceil(last / 60) * 60, DEFAULT_CALENDAR_HOURS.end),
  };
}

/** Sorts intervals and joins any that overlap or touch (9-12 + 12-17 → 9-17). */
export function mergeIntervals(intervals: Interval[]): Interval[] {
  const sorted = intervals
    .filter((i) => i.end > i.start)
    .map((i) => ({ ...i }))
    .sort((a, b) => a.start - b.start);
  const merged: Interval[] = [];
  for (const i of sorted) {
    const last = merged[merged.length - 1];
    if (last && i.start <= last.end) last.end = Math.max(last.end, i.end);
    else merged.push(i);
  }
  return merged;
}

/** Removes the `remove` times from `from` (both lists may be unsorted). */
export function subtractIntervals(from: Interval[], remove: Interval[]): Interval[] {
  let result = mergeIntervals(from);
  for (const r of mergeIntervals(remove)) {
    result = result.flatMap((i) => {
      if (r.end <= i.start || r.start >= i.end) return [i]; // no overlap
      const parts: Interval[] = [];
      if (r.start > i.start) parts.push({ start: i.start, end: r.start });
      if (r.end < i.end) parts.push({ start: r.end, end: i.end });
      return parts;
    });
  }
  return result;
}

function coversDate(e: ScheduleException, date: Date): boolean {
  const t = date.getTime();
  return e.startDate.getTime() <= t && t <= e.endDate.getTime();
}

/** The times one dentist works on one date, sorted and merged. */
export function workingIntervals(
  date: Date,
  shifts: WeeklyShift[],
  exceptions: ScheduleException[],
): Interval[] {
  const weekday = isoWeekday(date);
  const today = exceptions.filter((e) => coversDate(e, date));

  const working: Interval[] = [
    ...shifts
      .filter((s) => s.weekday === weekday && shiftAppliesOn(s, date))
      .map((s) => ({ start: s.startMinute, end: s.endMinute })),
    ...today
      .filter((e) => e.kind === "EXTRA_SHIFT" && e.startMinute !== null && e.endMinute !== null)
      .map((e) => ({ start: e.startMinute!, end: e.endMinute! })),
  ];

  const leave: Interval[] = today
    .filter((e) => e.kind === "LEAVE")
    .map((e) =>
      e.startMinute === null || e.endMinute === null
        ? { start: 0, end: MINUTES_PER_DAY } // the whole day
        : { start: e.startMinute, end: e.endMinute },
    );

  return subtractIntervals(working, leave);
}

/** True when the whole of start-end falls inside one working interval. */
export function isWorkingDuring(intervals: Interval[], start: number, end: number): boolean {
  return intervals.some((i) => i.start <= start && end <= i.end);
}

// ---- Reading and showing times ----

/** 540 → "09:00", 1440 → "24:00". */
export function formatMinutes(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/** "9:00" or "09:00" → 540. Returns null for anything else. "24:00" is allowed (end of day). */
export function parseTimeOfDay(input: string): number | null {
  const match = input.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (m > 59) return null;
  const total = h * 60 + m;
  return total <= MINUTES_PER_DAY ? total : null;
}

/** The time choices shown in the forms: every 15 minutes from 06:00 to 22:00. */
export const TIME_STEP = 15;
export const FIRST_TIME = 6 * 60;
export const LAST_TIME = 22 * 60;

export function timeChoices(): number[] {
  const out: number[] = [];
  for (let m = FIRST_TIME; m <= LAST_TIME; m += TIME_STEP) out.push(m);
  return out;
}

// ---- How long weekly hours last ----

/** The "Until" choices in the weekly-hours form. */
export const UNTIL_CHOICES = ["none", "1w", "2w", "1m", "2m", "3m", "6m", "1y", "date"] as const;
export type UntilChoice = (typeof UNTIL_CHOICES)[number];

export function isUntilChoice(value: string): value is UntilChoice {
  return (UNTIL_CHOICES as readonly string[]).includes(value);
}

/** The day before the same date `months` later (clamped: 31/01 + 1 month → 28/02). */
function lastDayAfterMonths(start: Date, months: number): Date {
  const y = start.getUTCFullYear();
  const m = start.getUTCMonth() + months;
  const daysInTarget = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const d = start.getUTCDate();
  return d > daysInTarget ? new Date(Date.UTC(y, m, daysInTarget)) : new Date(Date.UTC(y, m, d - 1));
}

/**
 * The last working day for a period starting on `start`, e.g. 1 week from
 * Mon 16/11 → Sun 22/11, 1 month from 16/11 → 15/12. Null for "no end date"
 * and for "choose a date" (the date is typed in separately).
 */
export function periodEnd(start: Date, choice: UntilChoice): Date | null {
  const day = (n: number) =>
    new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate() + n));
  switch (choice) {
    case "1w": return day(6);
    case "2w": return day(13);
    case "1m": return lastDayAfterMonths(start, 1);
    case "2m": return lastDayAfterMonths(start, 2);
    case "3m": return lastDayAfterMonths(start, 3);
    case "6m": return lastDayAfterMonths(start, 6);
    case "1y": return lastDayAfterMonths(start, 12);
    default: return null;
  }
}

// ---- Weeks of a month (for the calendar's week picker) ----

/** The Mondays of every week that has at least one day in the given month (1-12). */
export function weeksOfMonth(year: number, month: number): Date[] {
  const first = new Date(Date.UTC(year, month - 1, 1));
  const last = new Date(Date.UTC(year, month, 0));
  const out: Date[] = [];
  for (let m = startOfWeek(first); m.getTime() <= last.getTime(); m = new Date(m.getTime() + 7 * 86_400_000)) {
    out.push(m);
  }
  return out;
}