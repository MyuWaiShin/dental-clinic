// One appointment: who, with whom, what, when, and the patient's medical
// alerts; the next status step(s) and undo; Edit / reschedule (while Booked);
// Cancel with a reason; and the history of changes.
import { Check, TriangleAlert, Undo2 } from "lucide-react";
import { Notice } from "@/components/notice";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getStaff } from "@/lib/auth/staff";
import { getAppointment, getAppointmentHistory, minutesOf } from "@/lib/appointments/queries";
import { canCancel, canEdit, nextSteps } from "@/lib/appointments/status";
import { calendarDayHref } from "@/lib/appointments/links";
import { readFrom, withFrom } from "@/lib/back";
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
import { getInvoiceForAppointment } from "@/lib/invoices/queries";
import { invoiceLabel } from "@/lib/invoices/totals";
import { formatKyat } from "@/lib/money";
import { balanceOf } from "@/lib/payments/payments";
import { ConfirmAction } from "@/components/confirm-action";
import { cn } from "@/lib/utils";

// Every staff page checks the login on the server before showing anything,
// so it waits for the server on purpose (no instant navigation).
export const instant = false;

const ERRORS = ["changedElsewhere", "notAllowed", "slotTaken", "saveFailed"] as const;
/** The visit's progress, in order. */
const PROGRESS = ["BOOKED", "ARRIVED", "IN_TREATMENT", "COMPLETED"] as const;
/** Fields shown in the history when an appointment is changed. */
const CHANGE_FIELDS = ["startsAt", "dentistId", "bookingTypeId", "notes"] as const;

export default async function AppointmentPage({ params, searchParams }: PageProps<"/calendar/appointments/[id]">) {
  const staff = await getStaff();
  const { id } = await params;
  const query = await searchParams;
  // Opened from the Today screen? Then "back" leads there, and the note is passed on.
  const from = readFrom(query.from);
  const back = from ?? "";
  const a = await getAppointment(id);
  if (!a) notFound();
  const [history, invoice] = await Promise.all([getAppointmentHistory(a.id), getInvoiceForAppointment(a.id)]);

  const t = await getTranslations("appointment");
  const tTypes = await getTranslations("bookingTypes");
  const tStatus = await getTranslations("appointmentStatus");
  const tKind = await getTranslations("alertKind");
  const tDay = await getTranslations("weekday");
  const tBack = await getTranslations("back");
  const tCommon = await getTranslations("common");
  const tPay = await getTranslations("payments");

  const { date } = clinicDateAndMinute(a.startsAt);
  const { start, end } = minutesOf(a);
  const price = priceText(a);
  const steps = nextSteps(a.status, date, todayInClinic());
  // The next step forward (not No-show: that's under "Change or cancel"), and the undo.
  const forward = steps.find((s) => s.kind === "forward" && s.to !== "NO_SHOW");
  const undo = steps.find((s) => s.kind === "undo");
  const noShow = steps.some((s) => s.to === "NO_SHOW");
  const currentStep = (PROGRESS as readonly string[]).indexOf(a.status);
  // When each status was last reached, and by whom (from the history, oldest first).
  const reached: Partial<Record<string, { at: Date; who: string }>> = {};
  for (const h of [...history].reverse()) {
    if (h.action === "CREATE") reached.BOOKED = { at: h.at, who: h.actorName };
    const c = (h.changes ?? {}) as Record<string, unknown>;
    if (Array.isArray(c.status)) reached[String(c.status[1])] = { at: h.at, who: h.actorName };
  }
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
      <main className="mx-auto flex w-full max-w-7xl flex-col gap-4 p-4 md:p-6">
        {from ? (
          <BackLink href="/" label={tBack("today")} />
        ) : (
          <BackLink href={calendarDayHref(date, todayInClinic())} label={tBack("calendar")} />
        )}
        <div className="flex flex-wrap items-start gap-3">
          <div>
            <p className="font-mono text-xs text-muted-foreground">{patientLabel(a.patient.patientNumber)}</p>
            <h1 className="text-2xl font-semibold">
              <Link href={withFrom(`/patients/${a.patient.id}`, from)} className="underline-offset-4 hover:underline">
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
          <Notice className="max-w-2xl">{t("saved")}</Notice>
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
                <Badge className={ALERT_CLASSES.badge}><TriangleAlert aria-hidden className="size-3" /> {tKind(m.kind)}</Badge>
                <span className="font-medium">{m.details}</span>
              </div>
            ))}
          </section>
        )}

        {/* Box 1: the visit's progress through the day, with when each step
            was recorded and by whom; one button for the next step. */}
        <Card className="max-w-2xl">
          <CardHeader>
            <CardTitle>{t("progress.title")}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {a.status === "NO_SHOW" || a.status === "CANCELLED" ? (
              // Ended without a visit: say so plainly.
              <div className="flex flex-wrap items-center gap-3 rounded-lg border border-dashed px-4 py-3 text-sm">
                <span className="font-medium">{tStatus(a.status)}</span>
                {reached[a.status] && (
                  <span className="text-muted-foreground">
                    {formatMoment(reached[a.status]!.at)} · {reached[a.status]!.who}
                  </span>
                )}
                {a.status === "CANCELLED" && a.cancelReason && <span>· {a.cancelReason}</span>}
                {undo && (
                  <form action={changeStatusAction.bind(null, a.id, a.status, undo.to, version, back)} className="ml-auto">
                    <Button type="submit" variant="ghost" size="sm">
                      <Undo2 aria-hidden /> {t(`undo.${a.status}`)}
                    </Button>
                  </form>
                )}
              </div>
            ) : (
              <>
                {/* Booked ── Arrived ── In treatment ── Completed */}
                <ol className="grid grid-cols-4 gap-2" aria-label={t("progress.title")}>
                  {PROGRESS.map((s, i) => {
                    const done = i < currentStep;
                    const current = i === currentStep;
                    return (
                      <li key={s} aria-current={current ? "step" : undefined} className="flex flex-col gap-1.5">
                        <div className="flex items-center gap-2">
                          <span
                            aria-hidden
                            className={cn(
                              "flex size-6 shrink-0 items-center justify-center rounded-full border text-xs",
                              done && "border-foreground bg-foreground text-background",
                              current && "border-foreground ring-4 ring-foreground/10",
                              !done && !current && "text-muted-foreground",
                            )}
                          >
                            {done || (current && s === "COMPLETED") ? (
                              <Check className="size-3.5" />
                            ) : current ? (
                              <span className="size-2 rounded-full bg-foreground" />
                            ) : null}
                          </span>
                          {i < PROGRESS.length - 1 && (
                            <span aria-hidden className={cn("h-px flex-1", done ? "bg-foreground" : "bg-border")} />
                          )}
                        </div>
                        <span className={cn("text-sm", current ? "font-semibold" : done ? "" : "text-muted-foreground")}>
                          {tStatus(s)}
                        </span>
                        {(done || current) && reached[s] && (
                          <span className="text-xs text-muted-foreground tabular-nums">
                            {s === "BOOKED" ? formatMoment(reached[s]!.at).slice(0, 5) : formatMoment(reached[s]!.at).slice(11)}
                            {" · "}
                            {reached[s]!.who}
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ol>

                {forward || undo ? (
                  <div className="flex flex-wrap items-center gap-3 border-t pt-4">
                    {forward && (
                      <form action={changeStatusAction.bind(null, a.id, a.status, forward.to, version, back)}>
                        <Button type="submit">{t(`step.${forward.to}`)}</Button>
                      </form>
                    )}
                    {undo && (
                      <form action={changeStatusAction.bind(null, a.id, a.status, undo.to, version, back)} className="ml-auto">
                        <Button type="submit" variant="ghost" size="sm" className="text-muted-foreground">
                          <Undo2 aria-hidden /> {t("progress.undo")}
                        </Button>
                      </form>
                    )}
                  </div>
                ) : a.status === "BOOKED" ? (
                  <p className="border-t pt-4 text-sm text-muted-foreground">{t("futureNote")}</p>
                ) : null}
              </>
            )}
          </CardContent>
        </Card>

        {/* Box 2: when the plan changes. Shown until treatment starts; every
            option is always there, greyed out with the reason when it can't
            be used right now. */}
        {(a.status === "BOOKED" || a.status === "ARRIVED") && (
          <Card className="max-w-2xl">
            <CardHeader>
              <CardTitle>{t("change.title")}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <p className="text-sm text-muted-foreground">{t("change.hint")}</p>
              <div className="flex flex-wrap items-start gap-2">
                {canEdit(a.status) ? (
                  <Link href={`/calendar/appointments/${a.id}/edit`} className={buttonVariants({ variant: "outline" })}>
                    {t("edit")}
                  </Link>
                ) : (
                  <Button type="button" variant="outline" disabled aria-describedby="change-why">
                    {t("edit")}
                  </Button>
                )}
                {noShow ? (
                  <ConfirmAction
                    action={changeStatusAction.bind(null, a.id, a.status, "NO_SHOW", version, back)}
                    trigger={t("change.noShow")}
                    title={t("change.noShowTitle", { name: a.patient.fullName })}
                    description={t("change.noShowBody")}
                    confirm={t("change.noShow")}
                    cancel={tCommon("cancel")}
                  />
                ) : (
                  <Button type="button" variant="outline" disabled aria-describedby="change-why">
                    {t("change.noShow")}
                  </Button>
                )}
                {canCancel(a.status) && <CancelForm action={cancelAppointmentAction.bind(null, a.id, back)} version={version} />}
              </div>
              {/* Why some options are greyed out right now. */}
              {(!canEdit(a.status) || !noShow) && (
                <ul id="change-why" className="flex flex-col gap-0.5 text-xs text-muted-foreground">
                  {a.status === "ARRIVED" ? (
                    <>
                      <li>{t("change.whyArrivedReschedule")}</li>
                      <li>{t("change.whyArrivedNoShow")}</li>
                    </>
                  ) : (
                    !noShow && <li>{t("change.whyFutureNoShow")}</li>
                  )}
                </ul>
              )}
            </CardContent>
          </Card>
        )}

        {/* Box 3: the invoice for this visit (once the patient has arrived). */}
        <Card className="max-w-2xl">
          <CardHeader>
            <CardTitle>{t("invoice.title")}</CardTitle>
          </CardHeader>
          <CardContent>
            {invoice ? (
              <div className="flex flex-wrap items-center gap-3 text-sm">
                <span className="font-mono text-xs text-muted-foreground">{invoiceLabel(invoice.invoiceNumber)}</span>
                <span>{t("invoice.total", { amount: formatKyat(invoice.total) })}</span>
                {(() => {
                  const b = balanceOf(invoice.total, invoice.payments);
                  return (
                    <Badge variant={b.status === "PAID" ? "default" : "outline"}>
                      {tPay(`status.${b.status}`)}
                      {b.status === "PART_PAID" && ` · ${tPay("dueShort", { amount: formatKyat(b.due) })}`}
                    </Badge>
                  );
                })()}
                <Link href={withFrom(`/invoices/${invoice.id}`, from)} className={buttonVariants({ variant: "outline", className: "ml-auto" })}>
                  {t("invoice.open")}
                </Link>
              </div>
            ) : a.status === "ARRIVED" || a.status === "IN_TREATMENT" || a.status === "COMPLETED" ? (
              <div className="flex flex-wrap items-center gap-3 text-sm">
                <span className="text-muted-foreground">{t("invoice.none")}</span>
                <Link href={withFrom(`/invoices/new?appointment=${a.id}`, from)} className={buttonVariants({ className: "ml-auto" })}>
                  {t("invoice.create")}
                </Link>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">{t("invoice.notYet")}</p>
            )}
          </CardContent>
        </Card>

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
