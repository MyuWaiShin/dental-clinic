// The appointment calendar, in two tabs:
// - Today (the default, /calendar): today's day view, a column per dentist
//   working today, with today's bookings.
// - Book appointment (/calendar?tab=book): a week of dentists' working hours
//   (the same view as the Dentists page) with how many are booked; pick a
//   week or month ahead, then click a day (?tab=book&day=DD-MM-YYYY) to open
//   it, book in a free spot, or open an appointment.
import { Plus } from "lucide-react";
import { ArrowLeft, ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { getStaff } from "@/lib/auth/staff";
import { getDay } from "@/lib/appointments/queries";
import { isoWeekday } from "@/lib/dentists/schedule";
import { addDays, formatCalendarDate, parseDayMonthYear, todayInClinic, toDateParam } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { StaffHeader } from "@/components/staff-header";
import { buttonVariants } from "@/components/ui/button";
import { WeekPanel } from "../dentists/week-panel";
import { CalendarLegend, DayView } from "./day-view";

// Every staff page checks the login on the server before showing anything,
// so it waits for the server on purpose (no instant navigation).
export const instant = false;

export default async function CalendarPage({ searchParams }: PageProps<"/calendar">) {
  const staff = await getStaff();
  const t = await getTranslations("calendar");
  const params = await searchParams;
  const str = (k: string) => (typeof params[k] === "string" ? (params[k] as string).slice(0, 40) : "");

  // An old-style address (?date=… without a tab) opens that day under Book appointment.
  const day = str("day") || (!str("tab") ? str("date") : "");
  const tab = str("tab") === "book" || day ? "book" : "today";

  return (
    <>
      <StaffHeader staff={staff} />
      <main className="mx-auto flex w-full max-w-7xl flex-col gap-4 p-4 md:p-6">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold">{t("title")}</h1>
          <Link href="/calendar/new" className={buttonVariants({ className: "ml-auto" })}>
            <Plus aria-hidden /> {t("newAppointment")}
          </Link>
        </div>

        <nav aria-label={t("title")} className="flex gap-1 border-b">
          {(
            [
              ["today", "/calendar", t("tabToday")],
              ["book", "/calendar?tab=book", t("tabBook")],
            ] as const
          ).map(([key, href, label]) => (
            <Link
              key={key}
              href={href}
              aria-current={tab === key ? "page" : undefined}
              className={cn(
                "-mb-px border-b-2 px-3 py-2 text-sm font-medium",
                tab === key ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {label}
            </Link>
          ))}
        </nav>

        {tab === "today" ? (
          <OneDay date={todayInClinic()} mode="today" />
        ) : day ? (
          <BookDay raw={day} dentistId={str("dentist")} />
        ) : (
          <WeekPanel params={params} basePath="/calendar" baseQuery={{ tab: "book" }} forBooking />
        )}
      </main>
    </>
  );
}

/** Book appointment → one day: back to its week, previous / next day, the day view. */
async function BookDay({ raw, dentistId }: { raw: string; dentistId: string }) {
  const t = await getTranslations("calendar");
  const tErr = await getTranslations("fieldErrors");
  const parsed = parseDayMonthYear(raw);
  if (!parsed.ok) {
    return (
      <div className="flex flex-col items-start gap-3">
        <p className="text-sm text-destructive">{tErr(parsed.error)}</p>
        <Link href="/calendar?tab=book" className={buttonVariants({ variant: "outline" })}>
          <ArrowLeft aria-hidden /> {t("backToWeek")}
        </Link>
      </div>
    );
  }
  return <OneDay date={parsed.date} mode="book" dentistId={dentistId} />;
}

/** One day of appointments, as the Today tab or a day opened from the week. */
async function OneDay({ date, mode, dentistId }: { date: Date; mode: "today" | "book"; dentistId?: string }) {
  const t = await getTranslations("calendar");
  const tDay = await getTranslations("weekday");
  const today = todayInClinic();
  const isToday = date.getTime() === today.getTime();

  const day = await getDay(date);
  // From the week with one dentist chosen: show only that dentist's column.
  const columns = dentistId ? day.columns.filter((c) => c.id === dentistId) : day.columns;
  const filtered = columns.length > 0 && Boolean(dentistId);
  const shownColumns = filtered ? columns : day.columns;
  const appointments = filtered ? day.appointments.filter((a) => a.dentistId === dentistId) : day.appointments;
  const booked = appointments.filter((a) => a.status !== "NO_SHOW").length;

  const keep = filtered ? `&dentist=${dentistId}` : "";
  const dayHref = (d: Date) => `/calendar?tab=book&day=${toDateParam(d)}${keep}`;

  return (
    <section className="flex flex-col gap-3">
      {mode === "book" && (
        <Link
          href={`/calendar?tab=book&date=${toDateParam(date)}${keep}`}
          className="self-start text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
        >
          <ArrowLeft aria-hidden /> {t("backToWeek")}
        </Link>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-lg font-semibold">
          {tDay(`long.${isoWeekday(date)}`)} {formatCalendarDate(date)}
          {isToday && <span className="ml-2 text-sm font-normal text-muted-foreground">({t("today")})</span>}
        </h2>
        <span className="text-sm text-muted-foreground">{t("count", { count: booked })}</span>
        <div className="ml-auto flex flex-wrap gap-2">
          {mode === "book" && (
            <>
              <Link href={dayHref(addDays(date, -1))} className={buttonVariants({ variant: "outline" })}>
                <ChevronLeft aria-hidden /> {t("previousDay")}
              </Link>
              <Link href={dayHref(addDays(date, 1))} className={buttonVariants({ variant: "outline" })}>
                {t("nextDay")} <ChevronRight aria-hidden />
              </Link>
            </>
          )}
          <Link href={`/calendar/new?date=${toDateParam(date)}`} className={buttonVariants({ variant: "outline" })}>
            {t("bookThisDay")}
          </Link>
        </div>
      </div>

      {shownColumns.length === 0 ? (
        <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">{t("nobodyWorking")}</p>
      ) : (
        <>
          <DayView date={date} columns={shownColumns} appointments={appointments} />
          <CalendarLegend />
        </>
      )}
    </section>
  );
}
