// Dentists: who is working on a chosen date (today by default), then the
// list of all dentists with their weekly hours.
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { getStaff } from "@/lib/auth/staff";
import { getRoster, listDentists } from "@/lib/dentists/queries";
import { isoWeekday } from "@/lib/dentists/schedule";
import { formatInterval, formatIntervals } from "@/lib/dentists/format";
import { addDays, formatCalendarDate, parseDayMonthYear, toDateParam, todayInClinic } from "@/lib/dates";
import { StaffHeader } from "@/components/staff-header";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

// Every staff page checks the login on the server before showing anything,
// so it waits for the server on purpose (no instant navigation).
export const instant = false;

export default async function DentistsPage({ searchParams }: PageProps<"/dentists">) {
  const staff = await getStaff();
  const t = await getTranslations("dentists");
  const tDay = await getTranslations("weekday");
  const tErr = await getTranslations("fieldErrors");

  // Which date to show: ?date=DD-MM-YYYY, or today.
  const today = todayInClinic();
  const params = await searchParams;
  const raw = typeof params.date === "string" ? params.date.slice(0, 20) : "";
  const parsed = raw ? parseDayMonthYear(raw) : null;
  const date = parsed?.ok ? parsed.date : today;
  const dateError = parsed && !parsed.ok ? parsed.error : null;

  const [roster, dentists] = await Promise.all([getRoster(date), listDentists()]);
  const working = roster.filter((r) => r.intervals.length > 0);
  const notWorking = roster.filter((r) => r.intervals.length === 0);
  const isToday = date.getTime() === today.getTime();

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

        <Card>
          <CardHeader>
            <CardTitle>
              {t("rosterTitle", { day: tDay(`long.${isoWeekday(date)}`), date: formatCalendarDate(date) })}
              {isToday && <span className="ml-2 text-sm font-normal text-muted-foreground">({t("today")})</span>}
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="flex flex-wrap items-start gap-2">
              <Link href={`/dentists?date=${toDateParam(addDays(date, -1))}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                ← {t("previousDay")}
              </Link>
              {!isToday && (
                <Link href="/dentists" className={buttonVariants({ variant: "outline", size: "sm" })}>
                  {t("today")}
                </Link>
              )}
              <Link href={`/dentists?date=${toDateParam(addDays(date, 1))}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                {t("nextDay")} →
              </Link>
              <form action="/dentists" className="flex flex-wrap items-start gap-2 sm:ml-auto">
                <label htmlFor="date" className="sr-only">
                  {t("goToDate")}
                </label>
                <div className="flex flex-col gap-1">
                  <Input
                    id="date"
                    name="date"
                    defaultValue={raw && dateError ? raw : ""}
                    placeholder="DD/MM/YYYY"
                    inputMode="numeric"
                    autoComplete="off"
                    className="h-7 w-32"
                    aria-invalid={dateError ? true : undefined}
                    aria-describedby={dateError ? "date-error" : undefined}
                  />
                  {dateError && (
                    <p id="date-error" className="text-sm text-destructive">
                      {tErr(dateError)}
                    </p>
                  )}
                </div>
                <Button type="submit" variant="outline" size="sm">
                  {t("show")}
                </Button>
              </form>
            </div>

            {roster.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("noActiveDentists")}</p>
            ) : (
              <>
                {working.length === 0 ? (
                  <p className="rounded-lg border p-4 text-center text-muted-foreground">{t("nobodyWorking")}</p>
                ) : (
                  <ul className="flex flex-col gap-2">
                    {working.map((r) => (
                      <li key={r.id} className="flex flex-wrap items-center gap-3 rounded-lg border p-3">
                        <span aria-hidden className="size-3 rounded-full" style={{ backgroundColor: r.color }} />
                        <Link href={`/dentists/${r.id}`} className="font-medium underline-offset-4 hover:underline">
                          {r.name}
                        </Link>
                        <span>{formatIntervals(r.intervals)}</span>
                        {r.onLeave && (
                          <Badge variant="secondary">
                            {t("partLeave")}
                            {r.leaveNotes.length > 0 && `: ${r.leaveNotes.join("; ")}`}
                          </Badge>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
                {notWorking.length > 0 && (
                  <p className="text-sm text-muted-foreground">
                    {t("notWorking")}{" "}
                    {notWorking
                      .map((r) => (r.onLeave ? `${r.name} (${t("onLeave")}${r.leaveNotes.length ? `: ${r.leaveNotes.join("; ")}` : ""})` : r.name))
                      .join(", ")}
                  </p>
                )}
              </>
            )}
          </CardContent>
        </Card>

        <h2 className="text-lg font-semibold">{t("allDentists")}</h2>
        {dentists.length === 0 ? (
          <p className="rounded-lg border p-6 text-center text-muted-foreground">
            {staff.role === "admin" ? t("noneAdmin") : t("none")}
          </p>
        ) : (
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
                      : d.shifts.map((s) => `${tDay(`short.${s.weekday}`)} ${formatInterval(s.startMinute, s.endMinute)}`).join(" · ")}
                  </TableCell>
                  <TableCell>
                    {d.active ? <Badge variant="outline">{t("active")}</Badge> : <Badge variant="secondary">{t("inactive")}</Badge>}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </main>
    </>
  );
}
