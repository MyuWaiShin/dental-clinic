// One day of appointments: a column per dentist working that day, times down
// the left. Working hours are white; the rest of the day is a plain darker
// grey, so it can't be mistaken for free working time. Every
// 15 minutes is a link to book that dentist at that time; appointments sit
// on top as blocks (click one to open it, or drag a Booked one to move it:
// see day-dnd.tsx).
import { TriangleAlert } from "lucide-react";
import { getTranslations } from "next-intl/server";
import type { DayAppointment } from "@/lib/appointments/queries";
import { calendarHourRange, formatMinutes, isWorkingDuring, TIME_STEP, type Interval } from "@/lib/dentists/schedule";
import { formatInterval, formatIntervals } from "@/lib/dentists/format";
import { formatCalendarDate, todayInClinic, toDateParam } from "@/lib/dates";
import { DayDnD, DragBlock, DropSlot } from "./day-dnd";
import { ALERT_CLASSES } from "@/lib/patients/alert-style";
import { cn } from "@/lib/utils";

/** Height of one hour on screen, in pixels (15 minutes = 24 px). */
const HOUR_PX = 96;

/**
 * Not working: a plain grey halfway between white and the calendar's line
 * colour, so it's clearly darker than white but lighter than the lines.
 * Mixed from the theme's colours, so it also works in dark mode.
 */
const NOT_WORKING_BG = "color-mix(in oklch, var(--background), var(--border) 50%)";

type Column = { id: string; name: string; color: string; working: Interval[]; onLeave: boolean };

export async function DayView({
  date,
  columns,
  appointments,
}: {
  date: Date;
  columns: Column[];
  appointments: DayAppointment[];
}) {
  const t = await getTranslations("calendar");
  const tStatus = await getTranslations("appointmentStatus");

  const range = calendarHourRange([...columns.flatMap((c) => c.working), ...appointments]);
  const hours: number[] = [];
  for (let m = range.start; m < range.end; m += 60) hours.push(m);
  const slots: number[] = [];
  for (let m = range.start; m < range.end; m += TIME_STEP) slots.push(m);
  const height = ((range.end - range.start) / 60) * HOUR_PX;
  const toPx = (minute: number) => ((minute - range.start) / 60) * HOUR_PX;
  const dateParam = toDateParam(date);
  // Only appointments on today or later can be dragged (and only while Booked).
  const movable = date.getTime() >= todayInClinic().getTime();

  return (
    <DayDnD date={formatCalendarDate(date)}>
    <div className="overflow-x-auto rounded-lg border">
      <div
        className="grid"
        style={{ gridTemplateColumns: `3.5rem repeat(${columns.length}, minmax(10rem, 1fr))` }}
      >
        {/* Header: one dentist per column */}
        <div className="sticky left-0 z-20 border-b bg-muted/40" />
        {columns.map((c) => (
          <div key={c.id} className="flex flex-col gap-0.5 border-b border-l bg-muted/40 px-2 py-2 text-sm">
            <span className="flex items-center gap-2">
              <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: c.color }} />
              <span className="truncate font-medium">{c.name}</span>
            </span>
            {/* The working hours in words, e.g. "14:00–19:00" */}
            <span className="text-xs text-muted-foreground tabular-nums">
              {c.working.length > 0 ? formatIntervals(c.working) : t("notWorking")}
              {c.onLeave && ` · ${t("partLeave")}`}
            </span>
          </div>
        ))}

        {/* Hour labels */}
        <div className="relative sticky left-0 z-20 bg-background" style={{ height }}>
          {hours.map((m) => (
            <span
              key={m}
              className="absolute right-1.5 text-xs text-muted-foreground tabular-nums"
              style={{ top: toPx(m) + 2 }}
            >
              {formatMinutes(m)}
            </span>
          ))}
        </div>

        {columns.map((c) => (
          <div
            key={c.id}
            className="relative border-l"
            style={{ height, backgroundColor: NOT_WORKING_BG }}
          >
            {/* Working hours: white */}
            {c.working.map((w) => (
              <div
                key={w.start}
                aria-hidden
                className="absolute inset-x-0 bg-background"
                style={{ top: toPx(w.start), height: toPx(w.end) - toPx(w.start) }}
              />
            ))}
            {/* A faint line every hour */}
            {hours.map((m) => (
              <div key={m} aria-hidden className="absolute inset-x-0 border-t" style={{ top: toPx(m) }} />
            ))}
            {/* Every 15 minutes: book this dentist at this time */}
            {slots.map((m) => (
              <DropSlot
                key={m}
                dentistId={c.id}
                start={m}
                href={`/calendar/new?date=${dateParam}&time=${m}&dentist=${c.id}`}
                label={t("bookSlot", { dentist: c.name, time: formatMinutes(m) })}
                style={{ top: toPx(m), height: (TIME_STEP / 60) * HOUR_PX }}
              />
            ))}
            {/* Appointments */}
            {appointments
              .filter((a) => a.dentistId === c.id)
              .map((a) => {
                const faded = a.status === "NO_SHOW" || a.status === "COMPLETED";
                // Outside the dentist's hours as they are now (e.g. leave added after booking).
                const outside = !faded && !isWorkingDuring(c.working, a.start, a.end);
                return (
                  <DragBlock
                    key={a.id}
                    id={a.id}
                    version={a.updatedAt.toISOString()}
                    canDrag={movable && a.status === "BOOKED"}
                    href={`/calendar/appointments/${a.id}`}
                    className={cn(
                      "absolute inset-x-1 z-10 flex flex-col gap-0.5 overflow-hidden rounded-md border border-l-4 bg-background px-2 py-1 text-xs leading-tight shadow-sm hover:shadow-md",
                      outside && "border-dashed border-foreground/40",
                      faded && "opacity-60",
                    )}
                    style={{
                      top: toPx(a.start) + 1,
                      height: Math.max(toPx(a.end) - toPx(a.start) - 2, 20),
                      borderLeftColor: a.bookingType.color,
                    }}
                  >
                    <span className="flex items-center gap-1.5">
                      <span className="tabular-nums text-muted-foreground">{formatInterval(a.start, a.end)}</span>
                      {a.patient._count.medicalAlerts > 0 && (
                        <span className={cn("rounded px-1 text-[0.65rem]", ALERT_CLASSES.badge)} title={t("hasAlerts")}>
                          <TriangleAlert aria-label={t("hasAlerts")} className="my-0.5 size-3" />
                        </span>
                      )}
                      {a.status !== "BOOKED" && (
                        <span className="ml-auto rounded bg-muted px-1 text-[0.65rem]">{tStatus(a.status)}</span>
                      )}
                    </span>
                    <span className={cn("truncate font-medium", a.status === "NO_SHOW" && "line-through")}>
                      {a.patient.fullName}
                    </span>
                    <span className="truncate text-muted-foreground">{a.bookingType.name}</span>
                  </DragBlock>
                );
              })}
          </div>
        ))}
      </div>
    </div>
    </DayDnD>
  );
}

/** The key under the calendar: what the colours and marks mean. */
export async function CalendarLegend() {
  const t = await getTranslations("calendar");
  const swatch = "inline-block size-3.5 rounded-sm border";
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
      <span className="flex items-center gap-1.5">
        <span aria-hidden className={cn(swatch, "bg-background")} />
        {t("legend.working")}
      </span>
      <span className="flex items-center gap-1.5">
        <span aria-hidden className={swatch} style={{ backgroundColor: NOT_WORKING_BG }} />
        {t("legend.notWorking")}
      </span>
      <span className="flex items-center gap-1.5">
        <span aria-hidden className={cn("rounded px-1 py-0.5", ALERT_CLASSES.badge)}>
          <TriangleAlert className="size-3" />
        </span>
        {t("legend.alert")}
      </span>
      <span className="flex items-center gap-1.5">
        <span aria-hidden className={cn(swatch, "border-dashed border-foreground/40")} />
        {t("legend.outside")}
      </span>
      <span>{t("legend.actions")}</span>
    </div>
  );
}
