"use client";
// The patient form, used for "New patient" and "Edit patient".
// The server checks everything again; this form just shows the results clearly.

import Link from "next/link";
import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DateInput } from "@/components/date-input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { PatientFormState } from "@/lib/patients/form-state";
import type { PatientField } from "@/lib/patients/validation";
import { formatCalendarDate } from "@/lib/dates";
import { patientLabel } from "@/lib/patients/format";
import { ExistingAlertList, MedicalAlertRows } from "@/components/medical-alert-rows";

type Props = {
  action: (prev: PatientFormState, formData: FormData) => Promise<PatientFormState>;
  initialValues?: Partial<Record<PatientField, string>>;
  /** For edits: when the record was last saved (guards against overwriting). */
  version?: string;
  cancelHref: string;
  /** New patient: medical alerts can be entered on the same form */
  withAlerts?: boolean;
  /** Edit: the patient's current medical alerts (can be removed; new ones added) */
  existingAlerts?: { id: string; kind: string; details: string }[];
};

const selectClass =
  "h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20";

export function PatientForm({ action, initialValues = {}, version, cancelHref, withAlerts = false, existingAlerts }: Props) {
  const t = useTranslations("patientForm");
  const tErr = useTranslations("fieldErrors");
  const tGender = useTranslations("gender");
  const tCommon = useTranslations("common");
  const [state, formAction, pending] = useActionState(action, {});

  const values = state.values ?? initialValues;
  const errors = state.errors ?? {};
  const hasErrors = Object.keys(errors).length > 0;

  // Props for one field: its value from the last try and its error message.
  const field = (name: PatientField) => ({
    name,
    defaultValue: values[name] ?? "",
    error: errors[name] ? tErr(errors[name]) : undefined,
    requiredLabel: t("required"),
  });

  return (
    // The key makes the fields show what the server sent back after each try.
    <form key={JSON.stringify(state)} action={formAction} noValidate className="flex max-w-2xl flex-col gap-5">
      {version && <input type="hidden" name="version" value={version} />}

      {state.formError && (
        <Alert variant="destructive">
          <AlertDescription>{t(`formErrors.${state.formError}`)}</AlertDescription>
        </Alert>
      )}
      {(hasErrors || state.alertErrors) && (
        <Alert variant="destructive">
          <AlertDescription>{t("fixErrors")}</AlertDescription>
        </Alert>
      )}

      {state.duplicates && state.duplicates.length > 0 && (
        <Alert className="border-amber-400 bg-amber-50 text-amber-950 dark:bg-amber-950/30 dark:text-amber-100">
          <AlertTitle>{t("duplicatesTitle")}</AlertTitle>
          <AlertDescription className="flex flex-col gap-3 text-inherit">
            <p>{t("duplicatesBody")}</p>
            <ul className="flex flex-col gap-2">
              {state.duplicates.map((d) => (
                <li key={d.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md bg-white/70 px-3 py-2 dark:bg-black/20">
                  <span className="font-medium">
                    {patientLabel(d.patientNumber)} · {d.fullName}
                  </span>
                  <span>{d.phone}</span>
                  {d.dateOfBirth && <span>{formatCalendarDate(new Date(d.dateOfBirth))}</span>}
                  <span className="text-xs">({t(`duplicateReason.${d.reason}`)})</span>
                  {d.deleted ? (
                    <span className="ml-auto text-xs font-medium">{t("duplicateDeleted")}</span>
                  ) : (
                    <Link href={`/patients/${d.id}`} target="_blank" className="ml-auto underline">
                      {t("duplicateOpen")}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
            <label className="flex items-start gap-2 font-medium">
              <input
                type="checkbox"
                name="acknowledgedDuplicates"
                value={state.duplicates.map((d) => d.id).join(",")}
                className="mt-1 size-4"
              />
              {t("duplicatesConfirm")}
            </label>
          </AlertDescription>
        </Alert>
      )}

      <Field {...field("fullName")} label={t("fullName")} hint={t("fullNameHint")} required>
        {(p) => <Input {...p} autoComplete="off" autoFocus />}
      </Field>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field {...field("phone")} label={t("phone")} hint={t("phoneHint")} required>
          {(p) => <Input {...p} type="tel" inputMode="tel" autoComplete="off" />}
        </Field>
        <Field {...field("dateOfBirth")} label={t("dateOfBirth")} hint={t("dateOfBirthHint")}>
          {(p) => <DateInput {...p} />}
        </Field>
      </div>

      <Field {...field("gender")} label={t("gender")}>
        {(p) => (
          <select {...p} className={selectClass}>
            <option value="">{tCommon("notRecorded")}</option>
            <option value="FEMALE">{tGender("FEMALE")}</option>
            <option value="MALE">{tGender("MALE")}</option>
            <option value="OTHER">{tGender("OTHER")}</option>
          </select>
        )}
      </Field>

      <Field {...field("address")} label={t("address")}>
        {(p) => <Textarea {...p} rows={2} />}
      </Field>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field {...field("emergencyContactName")} label={t("emergencyContactName")}>
          {(p) => <Input {...p} autoComplete="off" />}
        </Field>
        <Field {...field("emergencyContactPhone")} label={t("emergencyContactPhone")} hint={t("phoneHint")}>
          {(p) => <Input {...p} type="tel" inputMode="tel" autoComplete="off" />}
        </Field>
      </div>

      <Field {...field("notes")} label={t("notes")} hint={withAlerts ? t("notesHintNew") : t("notesHint")}>
        {(p) => <Textarea {...p} rows={3} />}
      </Field>

      {withAlerts && (
        <MedicalAlertRows
          initial={state.alerts}
          errors={state.alertErrors}
          current={
            existingAlerts && existingAlerts.length > 0 ? (
              <ExistingAlertList alerts={existingAlerts} initialRemoved={state.removeAlertIds} />
            ) : undefined
          }
        />
      )}

      <div className="flex gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? tCommon("saving") : tCommon("save")}
        </Button>
        <Link href={cancelHref} className={buttonVariants({ variant: "outline" })}>
          {tCommon("cancel")}
        </Link>
      </div>
    </form>
  );
}

type FieldProps = {
  name: PatientField;
  label: string;
  hint?: string;
  required?: boolean;
  requiredLabel: string;
  defaultValue: string;
  error?: string;
  children: (props: {
    id: string;
    name: string;
    defaultValue: string;
    "aria-invalid"?: boolean;
    "aria-describedby"?: string;
  }) => React.ReactNode;
};

// One labelled field with its hint and error message.
function Field({ name, label, hint, required, requiredLabel, defaultValue, error, children }: FieldProps) {
  const describedBy = [hint && `${name}-hint`, error && `${name}-error`].filter(Boolean).join(" ");
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={name}>
        {label}
        {required && <span className="text-xs font-normal text-muted-foreground">({requiredLabel})</span>}
      </Label>
      {children({
        id: name,
        name,
        defaultValue,
        "aria-invalid": error ? true : undefined,
        "aria-describedby": describedBy || undefined,
      })}
      {hint && (
        <p id={`${name}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${name}-error`} className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
