// Dates are shown as DD/MM/YYYY. The clinic's time zone is Asia/Yangon.
//
// Two kinds of date:
// - Calendar dates (like a date of birth) have no time. They are stored as
//   midnight UTC, so we always format them in UTC to avoid shifting a day.
// - Moments (like "created at") are exact points in time. We show them in
//   Myanmar time.

export const CLINIC_TIME_ZONE = "Asia/Yangon";

export type DateParseError = "dateFormat" | "dateInvalid";

/** Reads "DD/MM/YYYY" (also accepts "-" or "." between parts). */
export function parseDayMonthYear(
  input: string,
): { ok: true; date: Date } | { ok: false; error: DateParseError } {
  const match = input.trim().match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})$/);
  if (!match) return { ok: false, error: "dateFormat" };
  const [, d, m, y] = match.map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  // Reject dates like 31/02/2020 that JavaScript would quietly roll over.
  if (
    date.getUTCFullYear() !== y ||
    date.getUTCMonth() !== m - 1 ||
    date.getUTCDate() !== d
  ) {
    return { ok: false, error: "dateInvalid" };
  }
  return { ok: true, date };
}

const pad = (n: number) => String(n).padStart(2, "0");

/** A calendar date (stored as UTC midnight) as DD/MM/YYYY. */
export function formatCalendarDate(date: Date): string {
  return `${pad(date.getUTCDate())}/${pad(date.getUTCMonth() + 1)}/${date.getUTCFullYear()}`;
}

/** An exact moment as DD/MM/YYYY HH:mm in Myanmar time. */
export function formatMoment(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: CLINIC_TIME_ZONE,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("day")}/${get("month")}/${get("year")} ${get("hour")}:${get("minute")}`;
}

/** Today's date in Myanmar, as UTC midnight (comparable with calendar dates). */
export function todayInClinic(now: Date = new Date()): Date {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: CLINIC_TIME_ZONE,
    day: "numeric",
    month: "numeric",
    year: "numeric",
  }).formatToParts(now);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return new Date(Date.UTC(get("year"), get("month") - 1, get("day")));
}

/** Age in whole years on the given day. */
export function ageInYears(birth: Date, today: Date = todayInClinic()): number {
  let age = today.getUTCFullYear() - birth.getUTCFullYear();
  const beforeBirthday =
    today.getUTCMonth() < birth.getUTCMonth() ||
    (today.getUTCMonth() === birth.getUTCMonth() &&
      today.getUTCDate() < birth.getUTCDate());
  if (beforeBirthday) age -= 1;
  return age;
}

/** A calendar date moved by a number of days (negative goes back). */
export function addDays(date: Date, days: number): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + days));
}

/** A calendar date for a web address, e.g. ?date=16-11-2026. */
export function toDateParam(date: Date): string {
  return formatCalendarDate(date).replaceAll("/", "-");
}

// ---- Exact moments for appointments ----
// Myanmar is always UTC+06:30 (it has no summer time), so a clinic date and
// a time of day map to one exact moment, and back.

/** Minutes Myanmar time is ahead of UTC. */
export const CLINIC_UTC_OFFSET_MINUTES = 6 * 60 + 30;

/** A clinic date (UTC midnight) plus minutes after midnight in Myanmar → the exact moment. */
export function clinicMoment(date: Date, minute: number): Date {
  return new Date(date.getTime() + (minute - CLINIC_UTC_OFFSET_MINUTES) * 60_000);
}

/** An exact moment → its clinic date (UTC midnight) and minutes after midnight in Myanmar. */
export function clinicDateAndMinute(moment: Date): { date: Date; minute: number } {
  const local = new Date(moment.getTime() + CLINIC_UTC_OFFSET_MINUTES * 60_000);
  return {
    date: new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate())),
    minute: local.getUTCHours() * 60 + local.getUTCMinutes(),
  };
}

/** Right now in Myanmar: today's clinic date and minutes after midnight. */
export function nowInClinic(): { date: Date; minute: number } {
  return clinicDateAndMinute(new Date());
}
