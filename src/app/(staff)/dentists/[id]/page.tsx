// One dentist: the next two weeks at a glance, weekly hours, leave and
// extra shifts, and the history of changes.
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getStaff } from "@/lib/auth/staff";
import { getDentist, getDentistHistory } from "@/lib/dentists/queries";
import { isoWeekday, shiftAppliesOn, workingIntervals } from "@/lib/dentists/schedule";
import { dentistAppointmentsBetween } from "@/lib/appointments/queries";
import { describeShiftPeriod, formatDateRange, formatInterval, formatIntervals } from "@/lib/dentists/format";
import { addDays, formatCalendarDate, formatMoment, todayInClinic } from "@/lib/dates";
import { StaffHeader } from "@/components/staff-header";
import { BackLink } from "@/components/back-link";
import { ConfirmAction } from "@/components/confirm-action";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  addExceptionAction,
  addShiftsAction,
  deleteDentistAction,
  removeExceptionAction,
  removeShiftAction,
  restoreDentistAction,
} from "../actions";
import { ShiftForm } from "./shift-form";
import { ExceptionForm } from "./exception-form";

// Every staff page checks the login on the server before showing anything,
// so it waits for the server on purpose (no instant navigation).
export const instant = false;

const PREVIEW_DAYS = 14;

export default async function DentistPage({ params }: PageProps<"/dentists/[id]">) {
  const staff = await getStaff();
  const { id } = await params;
  const dentist = await getDentist(id);
  if (!dentist) notFound();

  const t = await getTranslations("dentist");

  const tBack = await getTranslations("back");
  const tList = await getTranslations("dentists");
  const tDay = await getTranslations("weekday");
  const tCommon = await getTranslations("common");
  const isAdmin = staff.role === "admin";
  const deleted = dentist.archivedAt !== null;

  // A deleted dentist: only the admin may see the record (to restore it).
  if (deleted && !isAdmin) {
    return (
      <>
        <StaffHeader staff={staff} />
        <main className="mx-auto flex w-full max-w-7xl flex-col items-start gap-3 p-4 md:p-6">
          <h1 className="text-2xl font-semibold">{dentist.name}</h1>
          <Alert>
            <AlertDescription>{t("deletedNotice")}</AlertDescription>
          </Alert>
          <Link href="/dentists" className={buttonVariants({ variant: "outline" })}>
            {tCommon("back")}
          </Link>
        </main>
      </>
    );
  }

  const today = todayInClinic();
  const [history, upcoming] = await Promise.all([
    getDentistHistory(dentist.id),
    // Appointments still to come: the confirm windows say how many are affected.
    dentistAppointmentsBetween(dentist.id, today),
  ]);
  /** Upcoming appointments inside one set of weekly hours. */
  const affectedBy = (s: { weekday: number; startMinute: number; endMinute: number; validFrom: Date; validUntil: Date | null }) =>
    upcoming.filter(
      (a) => isoWeekday(a.date) === s.weekday && shiftAppliesOn(s, a.date) && a.start < s.endMinute && s.startMinute < a.end,
    ).length;
  const editable = !deleted;

  // The next 14 days, worked out with the same rules the calendar will use.
  const days = Array.from({ length: PREVIEW_DAYS }, (_, i) => {
    const date = addDays(today, i);
    const onLeave = dentist.exceptions.some(
      (e) => e.kind === "LEAVE" && e.startDate <= date && date <= e.endDate,
    );
    return { date, intervals: workingIntervals(date, dentist.shifts, dentist.exceptions), onLeave };
  });

  // "from 01/12/2026", "until 31/12/2026", both, or nothing (started, no end).
  const shiftPeriod = (s: { validFrom: Date; validUntil: Date | null }) =>
    describeShiftPeriod(s, today, tList);

  const describeException =(e: { kind: string; startDate: Date; endDate: Date; startMinute: number | null; endMinute: number | null }) =>
    `${formatDateRange(e.startDate, e.endDate)} · ${
      e.startMinute !== null && e.endMinute !== null ? formatInterval(e.startMinute, e.endMinute) : t("wholeDay")
    }`;

  return (
    <>
      <StaffHeader staff={staff} />
      <main className="mx-auto flex w-full max-w-7xl flex-col gap-4 p-4 md:p-6">
        <BackLink href="/dentists" label={tBack("dentists")} />
        <div className="flex flex-wrap items-center gap-3">
          <span aria-hidden className="size-5 rounded-full" style={{ backgroundColor: dentist.color }} />
          <h1 className="text-2xl font-semibold">{dentist.name}</h1>
          {!dentist.active && <Badge variant="secondary">{tList("inactive")}</Badge>}
          {isAdmin && (
            <div className="ml-auto flex flex-wrap gap-2">
              {editable && (
                <Link href={`/dentists/${dentist.id}/edit`} className={buttonVariants({ variant: "outline" })}>
                  {tCommon("edit")}
                </Link>
              )}
              {deleted ? (
                <ConfirmAction
                  action={restoreDentistAction.bind(null, dentist.id)}
                  trigger={t("restore")}
                  title={t("restoreTitle", { name: dentist.name })}
                  description={t("restoreBody")}
                  confirm={t("restore")}
                  cancel={tCommon("cancel")}
                />
              ) : (
                <ConfirmAction
                  action={deleteDentistAction.bind(null, dentist.id)}
                  trigger={t("delete")}
                  title={t("deleteTitle", { name: dentist.name })}
                  description={`${t("deleteBody", { name: dentist.name })} ${t("deleteAffects", { count: upcoming.length })}`.trim()}
                  confirm={t("delete")}
                  cancel={tCommon("cancel")}
                  destructive
                />
              )}
            </div>
          )}
        </div>

        {deleted && (
          <Alert variant="destructive">
            <AlertTitle>{t("deletedTitle", { date: formatMoment(dentist.archivedAt!) })}</AlertTitle>
            <AlertDescription>{t("deletedBody")}</AlertDescription>
          </Alert>
        )}
        {!dentist.active && !deleted && (
          <Alert>
            <AlertDescription>{t("inactiveNotice")}</AlertDescription>
          </Alert>
        )}

        {/* The next two weeks at a glance. */}
        <Card>
          <CardHeader>
            <CardTitle>{t("nextDays", { count: PREVIEW_DAYS })}</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-7">
              {days.map((d) => (
                <li
                  key={d.date.toISOString()}
                  className={`rounded-lg border p-2 text-sm ${d.intervals.length ? "" : "bg-muted/50 text-muted-foreground"}`}
                >
                  <p className="font-medium">
                    {tDay(`short.${isoWeekday(d.date)}`)} {formatCalendarDate(d.date)}
                  </p>
                  <p>
                    {d.intervals.length ? formatIntervals(d.intervals) : d.onLeave ? t("onLeave") : t("notWorking")}
                  </p>
                  {d.intervals.length > 0 && d.onLeave && <p className="text-xs">{t("partLeave")}</p>}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <div className="grid gap-4 lg:grid-cols-2">
          {/* Weekly hours */}
          <Card>
            <CardHeader>
              <CardTitle>{t("weeklyTitle")}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              {dentist.shifts.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t("weeklyNone")}</p>
              ) : (
                <ul className="flex flex-col gap-1.5 text-sm">
                  {dentist.shifts.map((s) => (
                    <li key={s.id} className="flex items-center gap-3">
                      <span className="w-24 font-medium">{tDay(`long.${s.weekday}`)}</span>
                      <span>{formatInterval(s.startMinute, s.endMinute)}</span>
                      {shiftPeriod(s) && <span className="text-muted-foreground">{shiftPeriod(s)}</span>}
                      {isAdmin && editable && (
                        <span className="ml-auto">
                          <ConfirmAction
                            action={removeShiftAction.bind(null, dentist.id, s.id)}
                            trigger={t("remove")}
                            title={t("removeShiftTitle")}
                            description={`${t("removeShiftBody", {
                              day: tDay(`long.${s.weekday}`),
                              hours: formatInterval(s.startMinute, s.endMinute),
                            })} ${t("removeShiftAffects", { count: affectedBy(s) })}`.trim()}
                            confirm={t("remove")}
                            cancel={tCommon("cancel")}
                            destructive
                            size="sm"
                          />
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              {isAdmin && editable && (
                <div className="border-t pt-4">
                  <ShiftForm action={addShiftsAction.bind(null, dentist.id)} />
                </div>
              )}
              {!isAdmin && <p className="text-xs text-muted-foreground">{t("weeklyAdminOnly")}</p>}
            </CardContent>
          </Card>

          {/* Leave and extra shifts */}
          <Card>
            <CardHeader>
              <CardTitle>{t("exceptionsTitle")}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              {dentist.exceptions.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t("exceptionsNone")}</p>
              ) : (
                <ul className="flex flex-col gap-2 text-sm">
                  {dentist.exceptions.map((e) => {
                    const past = e.endDate < today;
                    return (
                      <li key={e.id} className={`flex flex-wrap items-center gap-x-3 gap-y-1 ${past ? "text-muted-foreground" : ""}`}>
                        <Badge variant={e.kind === "LEAVE" ? "secondary" : "outline"}>{t(`kind.${e.kind}`)}</Badge>
                        <span className="font-medium">{describeException(e)}</span>
                        {e.note && <span>{e.note}</span>}
                        {past && <span className="text-xs">({t("past")})</span>}
                        {/* Past entries stay as they are: they are the record of what happened. */}
                        {editable && !past && (
                          <span className="ml-auto">
                            <ConfirmAction
                              action={removeExceptionAction.bind(null, dentist.id, e.id)}
                              trigger={t("remove")}
                              title={t(`removeExceptionTitle.${e.kind}`)}
                              description={t("removeExceptionBody", { what: describeException(e) })}
                              confirm={t("remove")}
                              cancel={tCommon("cancel")}
                              destructive
                              size="sm"
                            />
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
              {editable && (
                <div className="border-t pt-4">
                  <ExceptionForm action={addExceptionAction.bind(null, dentist.id)} />
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>{t("historyTitle")}</CardTitle>
          </CardHeader>
          <CardContent>
            {history.entries.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("historyEmpty")}</p>
            ) : (
              <ul className="flex flex-col gap-2 text-sm">
                {history.entries.map((h) => {
                  let what = "";
                  if (h.entity === "dentist_shifts") {
                    const s = history.shifts.get(h.entityId);
                    if (s) what = `${tDay(`long.${s.weekday}`)} ${formatInterval(s.startMinute, s.endMinute)}`;
                  } else if (h.entity === "dentist_exceptions") {
                    const e = history.exceptions.get(h.entityId);
                    if (e) what = `${t(`kind.${e.kind}`)}: ${describeException(e)}`;
                  } else if (h.action === "UPDATE" && h.changes && typeof h.changes === "object") {
                    what = Object.keys(h.changes)
                      .map((f) => (["name", "color", "active"].includes(f) ? t(`field.${f}`) : f))
                      .join(", ");
                  }
                  const entity = ["dentist_shifts", "dentist_exceptions"].includes(h.entity) ? h.entity : "dentists";
                  return (
                    <li key={String(h.id)} className="flex flex-wrap gap-x-3">
                      <span className="text-muted-foreground">
                        {t("historyItem", { date: formatMoment(h.at), who: h.actorName })}
                      </span>
                      <span>{t(`historyAction.${entity}.${h.action}`, { what })}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </main>
    </>
  );
}
