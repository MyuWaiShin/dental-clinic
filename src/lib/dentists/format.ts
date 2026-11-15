// Turning schedule data into short text for the screen (no words, only
// numbers and dates; words come from the translation files).
import { formatCalendarDate } from "@/lib/dates";
import { formatMinutes, type Interval } from "./schedule";

/** "09:00–17:00" */
export function formatInterval(start: number, end: number): string {
  return `${formatMinutes(start)}–${formatMinutes(end)}`;
}

/** "09:00–12:00, 13:00–17:00" */
export function formatIntervals(intervals: Interval[]): string {
  return intervals.map((i) => formatInterval(i.start, i.end)).join(", ");
}

/** "01/12/2026" or "01/12/2026 – 05/12/2026" */
export function formatDateRange(start: Date, end: Date): string {
  return start.getTime() === end.getTime()
    ? formatCalendarDate(start)
    : `${formatCalendarDate(start)} – ${formatCalendarDate(end)}`;
}
