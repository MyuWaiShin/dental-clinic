// The appointment calendar: one day (today by default), a column per dentist
// working that day. ?date=DD-MM-YYYY shows another day.
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { getStaff } from "@/lib/auth/staff";
import { getDay } from "@/lib/appointments/queries";
import { isoWeekday } from "@/lib/dentists/schedule";
import { addDays, formatCalendarDate, parseDayMonthYear, todayInClinic, toDateParam } from "@/lib/dates";
import { StaffHeader } from "@/components/staff-header";
import { Button, buttonVariants } from "@/components/ui/button";
import { DateInput } from "@/components/date-input";
import { DayView } from "./day-view";

// Every staff page checks the login on the server before showing anything,
// so it waits for the server on purpose (no instant navigation).
export const instant = false;

export default async function CalendarPage({ searchParams }: PageProps<"/calendar">) {
  const staff = await getStaff();
  const t = await getTranslations("calendar");
  const tDay = await getTranslations("weekday");
  const tErr = await getTranslations("fieldErrors");

  const today = todayInClinic();
  const params = await searchParams;
  const raw = typeof params.date === "string" ? params.date.slice(0, 20) : "";
  const parsed = raw ? parseDayMonthYear(raw) : null;
  const date = parsed?.ok ? parsed.date : today;
  const dateError = parsed && !parsed.ok ? parsed.error : null;
  const isToday = date.getTime() === today.getTime();

  const { columns, appointments } = await getDay(date);
  const booked = appointments.filter((a) => a.status !== "NO_SHOW").length;

  return (
    <>
      <StaffHeader staff={staff} />
      <main className="flex flex-col gap-4 p-4">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold">
            {tDay(`long.${isoWeekday(date)}`)} {formatCalendarDate(date)}
            {isToday && <span className="ml-2 text-base font-normal text-muted-foreground">({t("today")})</span>}
          </h1>
          <Link href={`/calendar/new?date=${toDateParam(date)}`} className={buttonVariants({ className: "ml-auto" })}>
            {t("newAppointment")}
          </Link>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link href={`/calendar?date=${toDateParam(addDays(date, -1))}`} className={buttonVariants({ variant: "outline" })}>
            ← {t("previousDay")}
          </Link>
          {isToday ? (
            <span aria-disabled className={buttonVariants({ variant: "outline", className: "pointer-events-none opacity-50" })}>
              {t("today")}
            </span>
          ) : (
            <Link href="/calendar" className={buttonVariants({ variant: "outline" })}>
              {t("today")}
            </Link>
          )}
          <Link href={`/calendar?date=${toDateParam(addDays(date, 1))}`} className={buttonVariants({ variant: "outline" })}>
            {t("nextDay")} →
          </Link>
          <form action="/calendar" className="flex items-center gap-2 sm:ml-4">
            <DateInput
              name="date"
              aria-label={t("goToDate")}
              defaultValue={raw && dateError ? raw : ""}
              className="w-36"
              aria-invalid={dateError ? true : undefined}
            />
            <Button type="submit" variant="outline">
              {t("show")}
            </Button>
          </form>
          <span className="text-sm text-muted-foreground sm:ml-auto">{t("count", { count: booked })}</span>
        </div>
        {dateError && <p className="text-sm text-destructive">{tErr(dateError)}</p>}

        {columns.length === 0 ? (
          <p className="rounded-lg border p-6 text-center text-muted-foreground">{t("nobodyWorking")}</p>
        ) : (
          <>
            <DayView date={date} columns={columns} appointments={appointments} />
            <p className="text-xs text-muted-foreground">{t("hint")}</p>
          </>
        )}
      </main>
    </>
  );
}
