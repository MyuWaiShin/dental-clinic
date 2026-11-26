// A week of working hours: one column per day (Monday first), hours running
// down the left. Each dentist's hours are a block in their own colour; when
// several dentists work the same day their blocks sit side by side.
import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import type { WeekRosterDentist } from "@/lib/dentists/queries";
import { calendarHourRange, formatMinutes, isoWeekday } from "@/lib/dentists/schedule";
import { formatInterval } from "@/lib/dentists/format";
import { formatCalendarDate } from "@/lib/dates";
import { cn } from "@/lib/utils";

/** Height of one hour on screen, in pixels. */
const HOUR_PX = 48;

export async function WeekCalendar({
  days,
  dentists,
  today,
  dayHref,
  booked,
}: {
  days: Date[];
  dentists: WeekRosterDentist[];
  today: Date;
  /** Calendar → Book appointment: where a day (its heading or a block) leads */
  dayHref?: (day: Date) => string;
  /** Calendar → Book appointment: appointments per "dentistId|dayTime" */
  booked?: Record<string, number>;
}) {
  const t = await getTranslations("dentists");
  const tDay = await getTranslations("weekday");

  const range = calendarHourRange(dentists.flatMap((d) => d.days.flatMap((day) => day.intervals)));
  const hours: number[] = [];
  for (let m = range.start; m < range.end; m += 60) hours.push(m);
  const height = ((range.end - range.start) / 60) * HOUR_PX;
  const toPx = (minute: number) => ((minute - range.start) / 60) * HOUR_PX;

  return (
    <div className="overflow-x-auto rounded-lg border">
      <div
        className="grid min-w-[720px] grid-cols-[3.5rem_repeat(7,minmax(0,1fr))]"
        role="group"
        aria-label={t("calendarLabel", { start: formatCalendarDate(days[0]) })}
      >
        {/* Header row: day names, and who is on leave that day */}
        <div className="border-b bg-muted/40" />
        {days.map((day, i) => {
          const isToday = day.getTime() === today.getTime();
          const onLeave = dentists.filter((d) => d.days[i].onLeave);
          return (
            <div
              key={day.getTime()}
              className={cn("flex flex-col gap-0.5 border-b border-l px-2 py-1.5", isToday ? "bg-primary/10" : "bg-muted/40")}
            >
              {(() => {
                const label = (
                  <>
                    {tDay(`short.${isoWeekday(day)}`)} {formatCalendarDate(day).slice(0, 5)}
                    {isToday && <span className="ml-1 text-xs text-primary">({t("today")})</span>}
                  </>
                );
                // On the Calendar, the day's heading opens that day.
                return dayHref ? (
                  <Link href={dayHref(day)} className={cn("inline-flex items-center gap-0.5 text-sm underline-offset-4 hover:underline", isToday && "font-semibold")}>
                    {label} <ChevronRight aria-hidden className="size-3.5" />
                  </Link>
                ) : (
                  <span className={cn("text-sm", isToday && "font-semibold")}>{label}</span>
                );
              })()}
              {onLeave.length > 0 && (
                <span className="text-xs text-muted-foreground">
                  {t("onLeaveList", {
                    names: onLeave
                      .map((d) => (d.days[i].intervals.length > 0 ? `${d.name} (${t("partDay")})` : d.name))
                      .join(", "),
                  })}
                </span>
              )}
            </div>
          );
        })}

        {/* Hour labels */}
        <div className="relative" style={{ height }}>
          {hours.map((m) => (
            <span
              key={m}
              className="absolute right-1.5 -translate-y-1/2 text-xs text-muted-foreground tabular-nums first:translate-y-0"
              style={{ top: toPx(m) }}
            >
              {formatMinutes(m)}
            </span>
          ))}
        </div>

        {/* One column per day */}
        {days.map((day, i) => {
          const isToday = day.getTime() === today.getTime();
          const working = dentists.filter((d) => d.days[i].intervals.length > 0);
          const lanes = working.length;
          return (
            <div
              key={day.getTime()}
              className={cn("relative border-l", isToday && "bg-primary/5")}
              style={{
                height,
                // a faint line at every hour
                backgroundImage: `repeating-linear-gradient(to bottom, var(--border) 0 1px, transparent 1px ${HOUR_PX}px)`,
              }}
            >
              {working.flatMap((d, lane) =>
                d.days[i].intervals.map((iv, n) => {
                  const hoursText = formatInterval(iv.start, iv.end);
                  // Booked count, shown once per dentist and day (on their first block).
                  const count = booked && n === 0 ? (booked[`${d.id}|${day.getTime()}`] ?? 0) : null;
                  return (
                    <Link
                      key={`${d.id}-${iv.start}`}
                      href={dayHref ? dayHref(day) : `/dentists/${d.id}`}
                      title={`${d.name} · ${hoursText}`}
                      aria-label={`${d.name}, ${tDay(`long.${isoWeekday(day)}`)} ${formatCalendarDate(day)}, ${hoursText}`}
                      className="absolute flex flex-col overflow-hidden rounded-md px-1.5 py-1 text-xs leading-tight text-white shadow-sm outline-offset-2 hover:brightness-110 focus-visible:outline-2"
                      style={{
                        backgroundColor: d.color,
                        top: toPx(iv.start) + 1,
                        height: Math.max(toPx(iv.end) - toPx(iv.start) - 2, 18),
                        left: `calc(${(lane * 100) / lanes}% + 2px)`,
                        width: `calc(${100 / lanes}% - 4px)`,
                      }}
                    >
                      <span className="truncate font-medium">{d.name}</span>
                      <span className="truncate tabular-nums opacity-90">{hoursText}</span>
                      {count !== null && <span className="truncate opacity-90">{t("bookedCount", { count })}</span>}
                    </Link>
                  );
                }),
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
