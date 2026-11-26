// One patient, for viewing and checking: medical alerts first (impossible to
// miss), then details, then the history of changes. Nothing is changed here:
// details and medical alerts are added on the New patient form and changed
// with Edit. After adding or editing, this page opens to check the result
// (?saved=added or ?saved=edited); Done goes back to the patients list.
import { TriangleAlert } from "lucide-react";
import { Notice } from "@/components/notice";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getStaff } from "@/lib/auth/staff";
import { getPatient, getPatientHistory } from "@/lib/patients/queries";
import { getPatientAppointments } from "@/lib/appointments/queries";
import { getPatientInvoices } from "@/lib/invoices/queries";
import { invoiceLabel } from "@/lib/invoices/totals";
import { balanceOf } from "@/lib/payments/payments";
import { formatKyat } from "@/lib/money";
import { formatInterval } from "@/lib/dentists/format";
import { patientLabel } from "@/lib/patients/format";
import { ageInYears, clinicDateAndMinute, formatCalendarDate, formatMoment, todayInClinic } from "@/lib/dates";
import { StaffHeader } from "@/components/staff-header";
import { BackLink } from "@/components/back-link";
import { readFrom } from "@/lib/back";
import { ConfirmAction } from "@/components/confirm-action";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { deletePatientAction, restorePatientAction } from "../actions";
import { ALERT_CLASSES } from "@/lib/patients/alert-style";

// Every staff page checks the login on the server before showing anything,
// so it waits for the server on purpose (no instant navigation).
export const instant = false;

export default async function PatientPage({ params, searchParams }: PageProps<"/patients/[id]">) {
  const staff = await getStaff();
  const { id } = await params;
  const { saved, from: fromParam } = await searchParams;
  // Opened from the Today screen? Then "back" and Done lead there.
  const from = readFrom(fromParam);
  const tBack = await getTranslations("back");
  const patient = await getPatient(id);
  if (!patient) notFound();

  const [history, visits, invoices] = await Promise.all([
    getPatientHistory(patient.id),
    getPatientAppointments(patient.id),
    getPatientInvoices(patient.id),
  ]);
  const invoiceRows = invoices.map((inv) => ({ ...inv, ...balanceOf(inv.total, inv.payments) }));
  const totalRemaining = invoiceRows.reduce((sum, r) => sum + Math.max(r.due, 0), 0);
  // Coming up: today or later, and not finished, cancelled or a no-show; soonest first.
  const today = todayInClinic();
  const isUpcoming = (v: (typeof visits)[number]) =>
    v.date.getTime() >= today.getTime() && (v.status === "BOOKED" || v.status === "ARRIVED" || v.status === "IN_TREATMENT");
  const upcoming = visits.filter(isUpcoming).reverse();
  const past = visits.filter((v) => !isUpcoming(v));
  const t = await getTranslations("patient");
  const tP = await getTranslations("patients");
  const tForm = await getTranslations("patientForm");
  const tKind = await getTranslations("alertKind");
  const tGender = await getTranslations("gender");
  const tCommon = await getTranslations("common");
  const tStatus = await getTranslations("appointmentStatus");
  const tPay = await getTranslations("payments");

  const deleted = patient.archivedAt !== null;
  const alerts = patient.medicalAlerts;
  const dash = "—";

  // A deleted patient: only the admin may see the record (to restore it).
  if (deleted && staff.role !== "admin") {
    return (
      <>
        <StaffHeader staff={staff} />
        <main className="mx-auto flex w-full max-w-7xl flex-col items-start gap-3 p-4 md:p-6">
          <h1 className="text-2xl font-semibold">{patient.fullName}</h1>
          <Alert>
            <AlertDescription>{t("deletedNotice")}</AlertDescription>
          </Alert>
          <Link href="/patients" className={buttonVariants({ variant: "outline" })}>
            {tCommon("back")}
          </Link>
        </main>
      </>
    );
  }

  const fieldLabel = (field: string) =>
    tForm.has(field as never) ? tForm(field as never) : field;

  return (
    <>
      <StaffHeader staff={staff} />
      <main className="mx-auto flex w-full max-w-7xl flex-col gap-4 p-4 md:p-6">
        {from ? <BackLink href="/" label={tBack("today")} /> : <BackLink href="/patients" label={t("backToList")} />}
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <p className="font-mono text-xs text-muted-foreground">
              {t("number", { number: patientLabel(patient.patientNumber) })}
            </p>
            <h1 className="text-2xl font-semibold">{patient.fullName}</h1>
          </div>
          <div className="ml-auto flex flex-wrap gap-2">
            {!deleted && (
              <Link href={`/calendar/new?patient=${patient.id}`} className={buttonVariants({ variant: "outline" })}>
                {t("bookAppointment")}
              </Link>
            )}
            {!deleted && (
              <Link href={`/patients/${patient.id}/edit`} className={buttonVariants({ variant: "outline" })}>
                {tCommon("edit")}
              </Link>
            )}
            {deleted ? (
              <ConfirmAction
                action={restorePatientAction.bind(null, patient.id)}
                trigger={t("restore")}
                title={t("restoreTitle", { name: patient.fullName })}
                description={t("restoreBody")}
                confirm={t("restore")}
                cancel={tCommon("cancel")}
              />
            ) : (
              <ConfirmAction
                action={deletePatientAction.bind(null, patient.id)}
                trigger={t("delete")}
                title={t("deleteTitle", { name: patient.fullName })}
                description={t("deleteBody", { name: patient.fullName })}
                confirm={t("delete")}
                cancel={tCommon("cancel")}
                destructive
              />
            )}
            <Link href={from ? "/" : "/patients"} className={buttonVariants()}>
              {t("done")}
            </Link>
          </div>
        </div>

        {/* Just added or edited: say so, and ask to check the details. */}
        {!deleted && (saved === "added" || saved === "edited") && (
          <Notice>{saved === "added" ? t("savedAdded") : t("savedEdited")}</Notice>
        )}

        {deleted && (
          <Alert variant="destructive">
            <AlertTitle>{t("deletedTitle", { date: formatMoment(patient.archivedAt!) })}</AlertTitle>
            <AlertDescription>{t("deletedBody")}</AlertDescription>
          </Alert>
        )}

        {/* Medical alerts: shown first; each alert is marked in orange so
            nobody misses it, while the box itself stays plain. */}
        <section aria-labelledby="alerts-title" className="rounded-xl border p-4">
          <h2 id="alerts-title" className="mb-2 flex items-center gap-2 text-lg font-semibold">
            {alerts.length > 0 && <TriangleAlert aria-hidden className="size-5 text-orange-600" />}
            {t("alertsTitle")}
          </h2>
          {alerts.length === 0 ? (
            <p className="text-muted-foreground">{t("noAlerts")}</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {alerts.map((a) => (
                <li key={a.id} className={`flex flex-wrap items-center gap-3 ${ALERT_CLASSES.item}`}>
                  <Badge className={ALERT_CLASSES.badge}>{tKind(a.kind)}</Badge>
                  <span className="font-medium">{a.details}</span>
                </li>
              ))}
            </ul>
          )}
          {!deleted && <p className="mt-3 text-xs text-muted-foreground">{t("alertsEditHint")}</p>}
        </section>

        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>{t("details")}</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
                <dt className="text-muted-foreground">{tForm("dateOfBirth")}</dt>
                <dd>
                  {patient.dateOfBirth
                    ? `${formatCalendarDate(patient.dateOfBirth)} (${tP("age", { age: ageInYears(patient.dateOfBirth) })})`
                    : tCommon("notRecorded")}
                </dd>
                <dt className="text-muted-foreground">{tForm("gender")}</dt>
                <dd>{patient.gender ? tGender(patient.gender) : tCommon("notRecorded")}</dd>
                <dt className="text-muted-foreground">{tForm("notes")}</dt>
                <dd className="whitespace-pre-wrap">{patient.notes ?? dash}</dd>
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t("contact")}</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
                <dt className="text-muted-foreground">{tForm("phone")}</dt>
                <dd>{patient.phone}</dd>
                <dt className="text-muted-foreground">{tForm("address")}</dt>
                <dd className="whitespace-pre-wrap">{patient.address ?? dash}</dd>
                <dt className="text-muted-foreground">{t("emergencyContact")}</dt>
                <dd>
                  {[patient.emergencyContactName, patient.emergencyContactPhone].filter(Boolean).join(" · ") || dash}
                </dd>
              </dl>
            </CardContent>
          </Card>
        </div>

        {/* Appointments: coming up first (soonest first), then past ones (latest first). */}
        <Card>
          <CardHeader>
            <CardTitle>{t("visitsTitle")}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {visits.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("visitsNone")}</p>
            ) : (
              ([
                ["upcoming", upcoming],
                ["past", past],
              ] as const).map(([key, list]) =>
                list.length === 0 ? null : (
                  <div key={key} className="flex flex-col gap-1.5">
                    <h3 className="text-sm font-medium text-muted-foreground">{t(`visits.${key}`)}</h3>
                    <ul className="flex flex-col divide-y rounded-lg border">
                      {list.map((v) => (
                        <li key={v.id}>
                          <Link
                            href={`/calendar/appointments/${v.id}`}
                            className={`flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-sm hover:bg-muted ${v.status === "CANCELLED" ? "text-muted-foreground" : ""}`}
                          >
                            <span className="w-40 tabular-nums">
                              {formatCalendarDate(v.date)} {formatInterval(v.start, v.end)}
                            </span>
                            <span className="flex items-center gap-1.5">
                              <span aria-hidden className="size-2.5 rounded-full" style={{ backgroundColor: v.bookingType.color }} />
                              {v.bookingType.name}
                            </span>
                            <span className="text-muted-foreground">{v.dentist.name}</span>
                            <Badge variant="outline" className="ml-auto">
                              {tStatus(v.status)}
                            </Badge>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                ),
              )
            )}
          </CardContent>
        </Card>

        {/* Invoices and what remains to be paid. */}
        <Card>
          <CardHeader>
            <CardTitle className="flex flex-wrap items-center gap-3">
              {t("invoicesTitle")}
              {totalRemaining > 0 ? (
                <Badge variant="outline">{t("totalRemaining", { amount: formatKyat(totalRemaining) })}</Badge>
              ) : (
                invoiceRows.length > 0 && <Badge>{t("allPaid")}</Badge>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {invoiceRows.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("invoicesNone")}</p>
            ) : (
              <ul className="flex flex-col divide-y rounded-lg border">
                {invoiceRows.map((r) => (
                  <li key={r.id}>
                    <Link
                      href={`/invoices/${r.id}`}
                      className="flex flex-wrap items-center gap-x-4 gap-y-1 px-3 py-2 text-sm hover:bg-muted"
                    >
                      <span className="font-mono text-xs text-muted-foreground">{invoiceLabel(r.invoiceNumber)}</span>
                      <span className="tabular-nums">
                        {formatCalendarDate(r.appointment ? clinicDateAndMinute(r.appointment.startsAt).date : clinicDateAndMinute(r.createdAt).date)}
                      </span>
                      <span className="tabular-nums">{t("invoiceLine", { total: formatKyat(r.total), paid: formatKyat(r.paid) })}</span>
                      <Badge variant={r.status === "PAID" ? "default" : "outline"} className="ml-auto">
                        {tPay(`status.${r.status}`)}
                        {r.status !== "PAID" && ` · ${tPay("dueShort", { amount: formatKyat(r.due) })}`}
                      </Badge>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("historyTitle")}</CardTitle>
          </CardHeader>
          <CardContent>
            {history.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("historyEmpty")}</p>
            ) : (
              <ul className="flex flex-col gap-2 text-sm">
                {history.map((h) => {
                  const entity = h.entity === "medical_alerts" ? "medical_alerts" : "patients";
                  const changed =
                    h.action === "UPDATE" && h.changes && typeof h.changes === "object"
                      ? Object.keys(h.changes).map(fieldLabel).join(", ")
                      : "";
                  return (
                    <li key={String(h.id)} className="flex flex-wrap gap-x-3">
                      <span className="text-muted-foreground">
                        {t("historyItem", { date: formatMoment(h.at), who: h.actorName })}
                      </span>
                      <span>{t(`historyAction.${entity}.${h.action}`, { fields: changed })}</span>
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
