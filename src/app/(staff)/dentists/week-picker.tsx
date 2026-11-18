"use client";
// Month, year and week dropdowns above the calendar: choosing one jumps
// straight there, instead of pressing "Next week" many times.
// Choosing a month or year shows the first week of that month.

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { selectClass } from "@/components/form-field";
import { weeksOfMonth } from "@/lib/dentists/schedule";
import { addDays, formatCalendarDate, parseDayMonthYear, toDateParam } from "@/lib/dates";

type Props = {
  /** Monday of the week shown, as DD-MM-YYYY */
  monday: string;
  /** The page to go to, e.g. "/dentists" or "/calendar" */
  basePath: string;
  /** Address parts to keep, e.g. { tab: "book", dentist: "<id>" } */
  keep?: Record<string, string>;
  /** The years offered */
  years: number[];
};

const MONTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;

export function WeekPicker({ monday, basePath, keep = {}, years }: Props) {
  const t = useTranslations("dentists");
  const tMonth = useTranslations("month");
  const router = useRouter();

  const parsed = parseDayMonthYear(monday);
  if (!parsed.ok) return null;
  const mon = parsed.date;
  // A week belongs to the month its Thursday is in (so 29/12–04/01 counts as January).
  const thursday = addDays(mon, 3);
  const year = thursday.getUTCFullYear();
  const month = thursday.getUTCMonth() + 1;
  const weeks = weeksOfMonth(year, month);

  const go = (date: Date) => {
    const q = new URLSearchParams({ ...keep, date: toDateParam(date) });
    router.push(`${basePath}?${q}`);
  };
  const firstOf = (y: number, m: number) => new Date(Date.UTC(y, m - 1, 1));

  return (
    // The chosen values (e.g. "November", "2026", "16/11 – 22/11") explain
    // themselves, so the labels are for screen readers only.
    <div className="flex flex-wrap items-center gap-2">
      <select
        aria-label={t("month")}
        className={`${selectClass} w-36 bg-background`}
        value={month}
        onChange={(e) => go(firstOf(year, Number(e.target.value)))}
      >
        {MONTHS.map((m) => (
          <option key={m} value={m}>
            {tMonth(String(m))}
          </option>
        ))}
      </select>
      <select
        aria-label={t("year")}
        className={`${selectClass} w-24 bg-background`}
        value={year}
        onChange={(e) => go(firstOf(Number(e.target.value), month))}
      >
        {years.map((y) => (
          <option key={y} value={y}>
            {y}
          </option>
        ))}
      </select>
      <select
        aria-label={t("week")}
        className={`${selectClass} w-40 bg-background`}
        value={toDateParam(mon)}
        onChange={(e) => {
          const p = parseDayMonthYear(e.target.value);
          if (p.ok) go(p.date);
        }}
      >
        {weeks.map((w) => (
          <option key={w.getTime()} value={toDateParam(w)}>
            {formatCalendarDate(w).slice(0, 5)} – {formatCalendarDate(addDays(w, 6)).slice(0, 5)}
          </option>
        ))}
      </select>
    </div>
  );
}
