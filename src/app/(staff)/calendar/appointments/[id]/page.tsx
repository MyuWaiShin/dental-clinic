// One appointment: who, with whom, what, when, and the patient's medical
// alerts; the next status step(s) and undo; Edit / reschedule (while Booked);
// Cancel with a reason; and the history of changes.
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getStaff } from "@/lib/auth/staff";
import { getAppointment, getAppointmentHistory, minutesOf } from "@/lib/appointments/queries";
import { canCancel, canEdit, nextSteps } from "@/lib/appointments/status";
import { calendarDayHref } from "@/lib/appointments/links";
import { formatInterval } from "@/lib/dentists/format";
import { isoWeekday } from "@/lib/dentists/schedule";
import { clinicDateAndMinute, formatCalendarDate, formatMoment, todayInClinic } from "@/lib/dates";
import { durationKey, splitDuration } from "@/lib/booking-types/durations";
import { priceText } from "@/lib/booking-types/price";
import { patientLabel } from "@/lib/patients/format";
import { ALERT_CLASSES } from "@/lib/patients/alert-style";
import { StaffHeader } from "@/components/staff-header";
import { BackLink } from "@/components/back-link";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cancelAppointmentAction, changeStatusAction } from "../../actions";
import { CancelForm } from "./cancel-form";

// Every staff page checks the login on the server before showing anything,
// so it waits for the server on purpose (no instant navigation).
export const instant = false;

const ERRORS = ["changedElsewhere", "notAllowed", "slotTaken", "saveFailed"] as const;
/** Fields shown in the history when an appointment is changed. */
const CHANGE_FIELDS = ["startsAt", "dentistId", "bookingTypeId", "notes"] as const;

export default async function AppointmentPage({ params, searchParams }: PageProps<"/calendar/appointments/[id]">) {
  const staff = await getStaff();
  const { id } = await params;
  const query = await searchParams;
  const a = await getAppointment(id);
  if (!a) notFound();
  const history = await getAppointmentHistory(a.id);

  const t = await getTranslations("appointment");
  const tTypes = await getTranslations("bookingTypes");
  const tStatus = await getTranslations("appointmentStatus");
  const tKind = await getTranslations("alertKind");
  const tDay = await getTranslations("weekday");
  const tBack = await getTranslations("back");
  const tCommon = await getTranslations("common");

  const { date } = clinicDateAndMinute(a.startsAt);
  const { start, end } = minutesOf(a);
  const price = priceText(a);
  const steps = nextSteps(a.status, date, todayInClinic());
  const version = a.updatedAt.toISOString();
  const error = ERRORS.find((e) => e === query.error);

  const rows: [string, React.ReactNode][] = [
    [t("when"), `${tDay(`long.${isoWeekday(date)}`)} ${formatCalendarDate(date)}, ${formatInterval(start, end)}`],
    [t("length"), tTypes(durationKey(a.durationMinutes), splitDuration(a.durationMinutes))],
    [
      t("dentist"),
      <span key="d" className="flex items-center gap-2">
        <span aria-hidden className="size-2.5 rounded-full" style={{ backgroundColor: a.dentist.color }} />
        <Link href={`/dentists/${a.dentist.id}`} className="underline-offset-4 hover:underline">
          {a.dentist.name}
        </Link>
      </span>,
    ],
    [
      t("bookingType"),
      <span key="b" className="flex items-center gap-2">
        <span aria-hidden className="size-2.5 rounded-full" style={{ backgroundColor: a.bookingType.color }} />
        {a.bookingType.name}
      </span>,
    ],
    [t("price"), tTypes(price.key, price.values)],
    [t("status"), <Badge key="s" variant="outline">{tStatus(a.status)}</Badge>],
  ];
  if (a.status === "CANCELLED" && a.cancelReason) rows.push([t("cancelledBecause"), a.cancelReason]);
  if (a.notes) rows.push([t("notes"), a.notes]);

  /** One history line, e.g. "Status: Booked → Arrived" or "Changed: time, dentist". */
  const describe = (action: string, changes: unknown): string => {
    if (action === "CREATE") return t("history.booked");
    const c = (changes ?? {}) as Record<string, unknown>;
    if (Array.isArray(c.status)) {
      const [from, to] = c.status as string[];
      const line = t("history.status", { from: tStatus(from as never), to: tStatus(to as never) });
      return typeof c.cancelReason === "string" ? `${line} (${c.cancelReason})` : line;
    }
    const fields = CHANGE_FIELDS.filter((f) => f in c).map((f) => t(`history.field.${f}`));
    return fields.length ? t("history.changed", { what: fields.join(", ") }) : t("history.changed", { what: "—" });
  };

  return (
    <>
      <StaffHeader staff={staff} />
      <main className="flex flex-col gap-4 p-4">
        <BackLink href={calendarDayHref(date, todayInClinic())} label={tBack("calendar")} />
        <div className="flex flex-wrap items-start gap-3">
          <div>
            <p className="font-mono text-xs text-muted-foreground">{patientLabel(a.patient.patientNumber)}</p>
            <h1 className="text-2xl font-semibold">
              <Link href={`/patients/${a.patient.id}`} className="underline-offset-4 hover:underline">
                {a.patient.fullName}
              </Link>
            </h1>
            <p className="text-sm text-muted-foreground">{a.patient.phone}</p>
          </div>
          <Badge variant="outline" className="ml-auto text-sm">
            {tStatus(a.status)}
          </Badge>
        </div>

        {query.saved === "1" && (
          <div role="status" className="max-w-2xl rounded-lg border bg-muted/40 px-4 py-3 text-sm">
            ✓ {t("saved")}
          </div>
        )}
        {error && (
          <Alert variant="destructive" className="max-w-2xl">
            <AlertDescription>{t(`statusErrors.${error}`)}</AlertDescription>
          </Alert>
        )}

        {a.patient.medicalAlerts.length > 0 && (
          <section aria-label={t("alerts")} className="flex max-w-2xl flex-col gap-1.5">
            {a.patient.medicalAlerts.map((m) => (
              <div key={m.id} className={`flex flex-wrap items-center gap-2 text-sm ${ALERT_CLASSES.item}`}>
                <Badge className={ALERT_CLASSES.badge}>⚠ {tKind(m.kind)}</Badge>
                <span className="font-medium">{m.details}</span>
              </div>
            ))}
          </section>
        )}

        {/* What can happen next: the next step(s), undo, edit, cancel. */}
        {(steps.length > 0 || canEdit(a.status) || canCancel(a.status)) && (
          <div className="flex max-w-2xl flex-wrap items-start gap-2">
            {steps
              .filter((s) => s.kind === "forward")
              .map((s) => (
                <form key={s.to} action={changeStatusAction.bind(null, a.id, a.status, s.to)}>
                  <input type="hidden" name="version" value={version} />
                  <Button type="submit" variant={s.to === "NO_SHOW" ? "outline" : "default"}>
                    {t(`step.${s.to}`)}
                  </Button>
                </form>
              ))}
            {canEdit(a.status) && (
              <Link href={`/calendar/appointments/${a.id}/edit`} className={buttonVariants({ variant: "outline" })}>
                {t("edit")}
              </Link>
            )}
            {steps
              .filter((s) => s.kind === "undo")
              .map((s) => (
                <form key={s.to} action={changeStatusAction.bind(null, a.id, a.status, s.to)}>
                  <input type="hidden" name="version" value={version} />
                  <Button type="submit" variant="ghost">
                    ↩ {t(`undo.${a.status}`)}
                  </Button>
                </form>
              ))}
            {canCancel(a.status) && (
              <div className="ml-auto">
                <CancelForm action={cancelAppointmentAction.bind(null, a.id)} version={version} />
              </div>
            )}
          </div>
        )}
        {a.status === "BOOKED" && steps.length === 0 && (
          <p className="max-w-2xl text-xs text-muted-foreground">{t("futureNote")}</p>
        )}

        {a.outsideHours && <p className="max-w-2xl text-sm text-muted-foreground">{t("outsideHoursNote")}</p>}

        <Card className="max-w-2xl">
          <CardHeader>
            <CardTitle>{t("details")}</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid grid-cols-[8rem_1fr] gap-x-4 gap-y-2 text-sm">
              {rows.map(([label, value]) => (
                <div key={label} className="contents">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          </CardContent>
        </Card>

        <Card className="max-w-2xl">
          <CardHeader>
            <CardTitle>{t("historyTitle")}</CardTitle>
          </CardHeader>
          <CardContent>
            {history.length === 0 ? (
              <p className="text-sm text-muted-foreground">{tCommon("notRecorded")}</p>
            ) : (
              <ul className="flex flex-col gap-2 text-sm">
                {history.map((h) => (
                  <li key={String(h.id)} className="flex flex-wrap gap-x-3">
                    <span className="text-muted-foreground">
                      {formatMoment(h.at)} · {h.actorName}
                    </span>
                    <span>{describe(h.action, h.changes)}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </main>
    </>
  );
}
