// Where "the calendar" is for one date: today → the Today tab; any other
// day → that day under Book appointment. Used after booking, and by the
// back links on the booking and appointment pages. (No server-only code, so
// the booking form in the browser can use it too.)
import { toDateParam } from "@/lib/dates";

export function calendarDayHref(date: Date, today: Date): string {
  return date.getTime() === today.getTime() ? "/calendar" : `/calendar?tab=book&day=${toDateParam(date)}`;
}
