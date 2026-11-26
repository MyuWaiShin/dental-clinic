// A week of dentists' working hours with all its controls: Go to (month /
// year / week, or a date), Previous / This / Next week, and a filter for one
// dentist. Shared by two pages:
// - Dentists (/dentists): clicking a block opens that dentist.
// - Calendar → Book appointment (/calendar?tab=book): each block also says
//   how many are booked, and clicking a day opens it to book or view.
import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { getWeekRoster } from "@/lib/dentists/queries";
import { startOfWeek } from "@/lib/dentists/schedule";
import { bookedCountsForWeek } from "@/lib/appointments/queries";
import { addDays, formatCalendarDate, parseDayMonthYear, toDateParam, todayInClinic } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { Button, buttonVariants } from "@/components/ui/button";
import { DateInput } from "@/components/date-input";
import { WeekCalendar } from "./week-calendar";
import { WeekPicker } from "./week-picker";

type Props = {
  params: Record<string, string | string[] | undefined>;
  /** The page this panel is on, e.g. "/dentists" or "/calendar" */
  basePath: string;
  /** Address parts that must stay, e.g. { tab: "book" } on the Calendar */
  baseQuery?: Record<string, string>;
  /** Calendar → Book appointment: show booked counts; days open the day view */
  forBooking?: boolean;
};

export async function WeekPanel({ params, basePath, baseQuery = {}, forBooking = false }: Props) {
  const t = await getTranslations("dentists");
  const tErr = await getTranslations("fieldErrors");

  // Which week: the week containing ?date=DD-MM-YYYY, or this week.
  const today = todayInClinic();
  const raw = typeof params.date === "string" ? params.date.slice(0, 20) : "";
  const parsed = raw ? parseDayMonthYear(raw) : null;
  const dateError = parsed && !parsed.ok ? parsed.error : null;
  const monday = startOfWeek(parsed?.ok ? parsed.date : today);
  const isThisWeek = monday.getTime() === startOfWeek(today).getTime();

  const [{ days, dentists }, booked] = await Promise.all([
    getWeekRoster(monday),
    forBooking ? bookedCountsForWeek(monday) : Promise.resolve(undefined),
  ]);

  // Only one dentist? (?dentist=<id>; an unknown id just shows everyone)
  const chosen = typeof params.dentist === "string" ? dentists.find((d) => d.id === params.dentist) : undefined;
  const shown = chosen ? [chosen] : dentists;
  const nobodyWorks = shown.every((d) => d.days.every((day) => day.intervals.length === 0));

  /** An address on this page, keeping baseQuery, for a week and dentist. */
  const href = (week: Date | null, dentistId: string | undefined) => {
    const q = new URLSearchParams(baseQuery);
    if (week) q.set("date", toDateParam(week));
    if (dentistId) q.set("dentist", dentistId);
    const s = q.toString();
    return s ? `${basePath}?${s}` : basePath;
  };
  const weekParam = isThisWeek ? null : monday;

  /** Calendar: the day view for one date (keeping the dentist filter). */
  const dayHref = (day: Date) => {
    const q = new URLSearchParams({ ...baseQuery, day: toDateParam(day) });
    if (chosen) q.set("dentist", chosen.id);
    return `${basePath}?${q}`;
  };

  // Years in the year picker: last year to two years ahead (and the one shown).
  const thisYear = today.getUTCFullYear();
  const shownYear = addDays(monday, 3).getUTCFullYear();
  const years = [...new Set([thisYear - 1, thisYear, thisYear + 1, thisYear + 2, shownYear])].sort();

  if (dentists.length === 0) {
    return <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">{t("noActiveDentists")}</p>;
  }

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">
        {t("weekTitle", { start: formatCalendarDate(days[0]), end: formatCalendarDate(days[6]) })}
        {isThisWeek && <span className="ml-2 text-sm font-normal text-muted-foreground">({t("thisWeek")})</span>}
      </h2>

      {/* All the controls in one panel: three labelled rows, everything the same height. */}
      <div className="divide-y rounded-lg border bg-muted/30 px-4">
        {/* 1. Jump to a month / year / week, or a typed date */}
        <ControlRow label={t("goTo")}>
          <WeekPicker
            monday={toDateParam(monday)}
            basePath={basePath}
            keep={{ ...baseQuery, ...(chosen ? { dentist: chosen.id } : {}) }}
            years={years}
          />
          <span aria-hidden className="hidden h-6 w-px bg-border sm:block" />
          <form action={basePath} className="flex items-center gap-2">
            {Object.entries(baseQuery).map(([k, v]) => (
              <input key={k} type="hidden" name={k} value={v} />
            ))}
            {chosen && <input type="hidden" name="dentist" value={chosen.id} />}
            <DateInput
              id="date"
              name="date"
              aria-label={t("goToDate")}
              defaultValue={raw && dateError ? raw : ""}
              className="w-36 bg-background"
              aria-invalid={dateError ? true : undefined}
              aria-describedby={dateError ? "date-error" : undefined}
            />
            <Button type="submit" variant="outline" className="bg-background">
              {t("show")}
            </Button>
          </form>
          {dateError && (
            <p id="date-error" className="basis-full text-sm text-destructive">
              {tErr(dateError)}
            </p>
          )}
        </ControlRow>

        {/* 2. One week back or forward */}
        <ControlRow label={t("week")}>
          <Link href={href(addDays(monday, -7), chosen?.id)} className={buttonVariants({ variant: "outline", className: "bg-background" })}>
            <ChevronLeft aria-hidden /> {t("previousWeek")}
          </Link>
          {isThisWeek ? (
            // Stays in place (greyed out) so the buttons never jump around.
            <span aria-disabled className={buttonVariants({ variant: "outline", className: "pointer-events-none opacity-50" })}>
              {t("thisWeek")}
            </span>
          ) : (
            <Link href={href(null, chosen?.id)} className={buttonVariants({ variant: "outline", className: "bg-background" })}>
              {t("thisWeek")}
            </Link>
          )}
          <Link href={href(addDays(monday, 7), chosen?.id)} className={buttonVariants({ variant: "outline", className: "bg-background" })}>
            {t("nextWeek")} <ChevronRight aria-hidden />
          </Link>
        </ControlRow>

        {/* 3. Show everyone, or pick one dentist */}
        <ControlRow label={t("showFor")}>
          <Link
            href={href(weekParam, undefined)}
            aria-current={!chosen ? "true" : undefined}
            className={cn(
              "flex h-8 items-center rounded-full border px-3.5 text-sm",
              !chosen ? "border-foreground bg-foreground text-background" : "bg-background hover:bg-muted",
            )}
          >
            {t("everyone")}
          </Link>
          {dentists.map((d) => {
            const active = chosen?.id === d.id;
            return (
              <Link
                key={d.id}
                href={href(weekParam, d.id)}
                aria-current={active ? "true" : undefined}
                className={cn(
                  "flex h-8 items-center gap-2 rounded-full border px-3.5 text-sm",
                  active ? "border-transparent text-white" : "bg-background hover:bg-muted",
                )}
                style={active ? { backgroundColor: d.color } : undefined}
              >
                {!active && <span aria-hidden className="size-2.5 rounded-full" style={{ backgroundColor: d.color }} />}
                {d.name}
              </Link>
            );
          })}
        </ControlRow>
      </div>

      {nobodyWorks && (
        <p className="rounded-lg border p-3 text-center text-muted-foreground">
          {chosen ? t("nobodyWorkingWeekOne", { name: chosen.name }) : t("nobodyWorkingWeek")}
        </p>
      )}

      <WeekCalendar
        days={days}
        dentists={shown}
        today={today}
        {...(forBooking ? { dayHref, booked } : {})}
      />
      <p className="text-xs text-muted-foreground">{forBooking ? t("bookingHint") : t("calendarHint")}</p>
    </section>
  );
}

/** One row of the calendar controls: a label on the left, the controls beside it. */
function ControlRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div role="group" aria-label={label} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:gap-4">
      <span className="w-20 shrink-0 text-sm font-medium text-muted-foreground">{label}</span>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}
