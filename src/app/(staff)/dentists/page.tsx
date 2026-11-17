// Dentists, in two tabs:
// - Calendar (the default): a week of working hours, one colour per dentist,
//   optionally for one dentist only (?dentist=<id>).
// - All dentists (?view=list): the list with each dentist's weekly hours.
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { getStaff } from "@/lib/auth/staff";
import { getWeekRoster, listDentists } from "@/lib/dentists/queries";
import { startOfWeek } from "@/lib/dentists/schedule";
import { describeShiftPeriod, formatInterval } from "@/lib/dentists/format";
import { addDays, formatCalendarDate, parseDayMonthYear, toDateParam, todayInClinic } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { StaffHeader } from "@/components/staff-header";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { WeekCalendar } from "./week-calendar";
import { WeekPicker } from "./week-picker";

// Every staff page checks the login on the server before showing anything,
// so it waits for the server on purpose (no instant navigation).
export const instant = false;

export default async function DentistsPage({ searchParams }: PageProps<"/dentists">) {
  const staff = await getStaff();
  const t = await getTranslations("dentists");
  const params = await searchParams;
  const view = params.view === "list" ? "list" : "calendar";

  return (
    <>
      <StaffHeader staff={staff} />
      <main className="flex flex-col gap-4 p-4">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold">{t("title")}</h1>
          {staff.role === "admin" && (
            <Link href="/dentists/new" className={buttonVariants({ className: "ml-auto" })}>
              {t("newDentist")}
            </Link>
          )}
        </div>

        <nav aria-label={t("title")} className="flex gap-1 border-b">
          {(
            [
              ["calendar", "/dentists", t("tabCalendar")],
              ["list", "/dentists?view=list", t("allDentists")],
            ] as const
          ).map(([key, href, label]) => (
            <Link
              key={key}
              href={href}
              aria-current={view === key ? "page" : undefined}
              className={cn(
                "-mb-px border-b-2 px-3 py-2 text-sm font-medium",
                view === key
                  ? "border-primary text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {label}
            </Link>
          ))}
        </nav>

        {view === "calendar" ? (
          <CalendarTab params={params} />
        ) : (
          <ListTab isAdmin={staff.role === "admin"} />
        )}
      </main>
    </>
  );
}

async function CalendarTab({ params }: { params: Record<string, string | string[] | undefined> }) {
  const t = await getTranslations("dentists");
  const tErr = await getTranslations("fieldErrors");

  // Which week: the week containing ?date=DD-MM-YYYY, or this week.
  const today = todayInClinic();
  const raw = typeof params.date === "string" ? params.date.slice(0, 20) : "";
  const parsed = raw ? parseDayMonthYear(raw) : null;
  const dateError = parsed && !parsed.ok ? parsed.error : null;
  const monday = startOfWeek(parsed?.ok ? parsed.date : today);
  const isThisWeek = monday.getTime() === startOfWeek(today).getTime();

  const { days, dentists } = await getWeekRoster(monday);

  // Only one dentist? (?dentist=<id>; an unknown id just shows everyone)
  const chosen = typeof params.dentist === "string" ? dentists.find((d) => d.id === params.dentist) : undefined;
  const shown = chosen ? [chosen] : dentists;
  const nobodyWorks = shown.every((d) => d.days.every((day) => day.intervals.length === 0));

  const href = (week: Date | null, dentistId: string | undefined) => {
    const q = new URLSearchParams();
    if (week) q.set("date", toDateParam(week));
    if (dentistId) q.set("dentist", dentistId);
    const s = q.toString();
    return s ? `/dentists?${s}` : "/dentists";
  };
  const weekParam = isThisWeek ? null : monday;

  // Years in the year picker: last year to two years ahead (and the one shown).
  const thisYear = today.getUTCFullYear();
  const shownYear = addDays(monday, 3).getUTCFullYear();
  const years = [...new Set([thisYear - 1, thisYear, thisYear + 1, thisYear + 2, shownYear])].sort();

  if (dentists.length === 0) {
    return <p className="rounded-lg border p-6 text-center text-muted-foreground">{t("noActiveDentists")}</p>;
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
          <WeekPicker monday={toDateParam(monday)} dentistId={chosen?.id} years={years} />
          <span aria-hidden className="hidden h-6 w-px bg-border sm:block" />
          <form action="/dentists" className="flex items-center gap-2">
            {chosen && <input type="hidden" name="dentist" value={chosen.id} />}
            <Input
              id="date"
              name="date"
              aria-label={t("goToDate")}
              defaultValue={raw && dateError ? raw : ""}
              placeholder="DD/MM/YYYY"
              inputMode="numeric"
              autoComplete="off"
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
            ← {t("previousWeek")}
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
            {t("nextWeek")} →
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

      <WeekCalendar days={days} dentists={shown} today={today} />
      <p className="text-xs text-muted-foreground">{t("calendarHint")}</p>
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

async function ListTab({ isAdmin }: { isAdmin: boolean }) {
  const t = await getTranslations("dentists");
  const tDay = await getTranslations("weekday");
  const dentists = await listDentists();
  const today = todayInClinic();

  if (dentists.length === 0) {
    return (
      <p className="rounded-lg border p-6 text-center text-muted-foreground">
        {isAdmin ? t("noneAdmin") : t("none")}
      </p>
    );
  }

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">{t("allDentists")}</h2>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("name")}</TableHead>
            <TableHead>{t("weeklyHours")}</TableHead>
            <TableHead>{t("status")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {dentists.map((d) => (
            <TableRow key={d.id} className={d.active ? "" : "text-muted-foreground"}>
              <TableCell>
                <span className="flex items-center gap-2">
                  <span aria-hidden className="size-3 shrink-0 rounded-full" style={{ backgroundColor: d.color }} />
                  <Link href={`/dentists/${d.id}`} className="font-medium underline-offset-4 hover:underline">
                    {d.name}
                  </Link>
                </span>
              </TableCell>
              <TableCell className="whitespace-normal">
                {d.shifts.length === 0
                  ? t("noHours")
                  : d.shifts
                      .map((s) => {
                        const period = describeShiftPeriod(s, today, t);
                        return `${tDay(`short.${s.weekday}`)} ${formatInterval(s.startMinute, s.endMinute)}${period ? ` (${period})` : ""}`;
                      })
                      .join(" · ")}
              </TableCell>
              <TableCell>
                {d.active ? <Badge variant="outline">{t("active")}</Badge> : <Badge variant="secondary">{t("inactive")}</Badge>}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </section>
  );
}
