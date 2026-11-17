// One patient: medical alerts first (impossible to miss), then details,
// then history of changes.
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getStaff } from "@/lib/auth/staff";
import { getPatient, getPatientHistory } from "@/lib/patients/queries";
import { patientLabel } from "@/lib/patients/format";
import { ageInYears, formatCalendarDate, formatMoment } from "@/lib/dates";
import { StaffHeader } from "@/components/staff-header";
import { BackLink } from "@/components/back-link";
import { ConfirmAction } from "@/components/confirm-action";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  addMedicalAlertAction,
  deletePatientAction,
  removeMedicalAlertAction,
  restorePatientAction,
} from "../actions";
import { AlertForm } from "./alert-form";
import { ALERT_CLASSES } from "@/lib/patients/alert-style";

// Every staff page checks the login on the server before showing anything,
// so it waits for the server on purpose (no instant navigation).
export const instant = false;

export default async function PatientPage({ params }: PageProps<"/patients/[id]">) {
  const staff = await getStaff();
  const { id } = await params;
  const patient = await getPatient(id);
  if (!patient) notFound();

  const history = await getPatientHistory(patient.id);
  const t = await getTranslations("patient");
  const tP = await getTranslations("patients");
  const tForm = await getTranslations("patientForm");
  const tKind = await getTranslations("alertKind");
  const tGender = await getTranslations("gender");
  const tCommon = await getTranslations("common");

  const deleted = patient.archivedAt !== null;
  const alerts = patient.medicalAlerts;
  const dash = "—";

  // A deleted patient: only the admin may see the record (to restore it).
  if (deleted && staff.role !== "admin") {
    return (
      <>
        <StaffHeader staff={staff} />
        <main className="flex flex-col items-start gap-3 p-4">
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
      <main className="flex flex-col gap-4 p-4">
        <BackLink href="/patients" label={t("backToList")} />
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <p className="font-mono text-xs text-muted-foreground">
              {t("number", { number: patientLabel(patient.patientNumber) })}
            </p>
            <h1 className="text-2xl font-semibold">{patient.fullName}</h1>
          </div>
          <div className="ml-auto flex flex-wrap gap-2">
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
          </div>
        </div>

        {deleted && (
          <Alert variant="destructive">
            <AlertTitle>{t("deletedTitle", { date: formatMoment(patient.archivedAt!) })}</AlertTitle>
            <AlertDescription>{t("deletedBody")}</AlertDescription>
          </Alert>
        )}

        {/* Medical alerts: shown first; each alert is marked in orange so
            nobody misses it, while the box itself stays plain. */}
        <section aria-labelledby="alerts-title" className="rounded-xl border p-4">
          <h2 id="alerts-title" className="mb-2 text-lg font-semibold">
            {alerts.length ? "⚠ " : ""}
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
                  {!deleted && (
                    <span className="ml-auto">
                      <ConfirmAction
                        action={removeMedicalAlertAction.bind(null, patient.id, a.id)}
                        trigger={t("alertRemove")}
                        title={t("alertRemoveTitle")}
                        description={t("alertRemoveBody", { details: a.details })}
                        confirm={t("alertRemove")}
                        cancel={tCommon("cancel")}
                        size="sm"
                      />
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
          {!deleted && (
            <div className="mt-4 border-t pt-4">
              <AlertForm action={addMedicalAlertAction.bind(null, patient.id)} />
            </div>
          )}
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

        <Card>
          <CardHeader>
            <CardTitle>{t("visitsTitle")}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">{t("visitsPlaceholder")}</p>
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
