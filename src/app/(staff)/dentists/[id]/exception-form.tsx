"use client";
// Record leave (a day off, several days, or part of a day) or an extra shift.
// Any staff member can use this.

import Link from "next/link";
import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DateInput } from "@/components/date-input";
import { FormField, selectClass } from "@/components/form-field";
import { formatMinutes, timeChoices } from "@/lib/dentists/schedule";
import type { ExceptionFormState } from "@/lib/dentists/form-state";

type Props = {
  action: (prev: ExceptionFormState, formData: FormData) => Promise<ExceptionFormState>;
};

export function ExceptionForm({ action }: Props) {
  const [state, formAction, pending] = useActionState(action, {});
  // A new key after each save (or failed try) resets the form to what the
  // server sent back: empty after a save, the typed values after an error.
  return <ExceptionFields key={JSON.stringify(state)} state={state} formAction={formAction} pending={pending} />;
}

function ExceptionFields({
  state,
  formAction,
  pending,
}: {
  state: ExceptionFormState;
  formAction: (formData: FormData) => void;
  pending: boolean;
}) {
  const t = useTranslations("dentist");
  const tErr = useTranslations("fieldErrors");
  const tCommon = useTranslations("common");
  const values = state.errors || state.formError || state.conflicts ? (state.values ?? {}) : {};
  const errors = state.errors ?? {};
  const err = (f: keyof typeof errors) => (errors[f] ? tErr(errors[f]) : undefined);

  // Which fields to show depends on the choices made.
  const [kind, setKind] = useState(values.kind || "LEAVE");
  const [wholeDay, setWholeDay] = useState(values.kind ? values.wholeDay === "on" : true);
  const showTimes = kind === "EXTRA_SHIFT" || !wholeDay;
  const times = timeChoices();

  return (
    <form
      action={formAction}
      noValidate
      className="flex flex-col gap-4"
    >
      <p className="text-sm font-medium">{t("addException")}</p>

      <fieldset className="flex flex-wrap gap-2">
        <legend className="sr-only">{t("exceptionKind")}</legend>
        {(["LEAVE", "EXTRA_SHIFT"] as const).map((k) => (
          <label
            key={k}
            className="flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 text-sm has-checked:border-foreground has-checked:bg-muted"
          >
            <input
              type="radio"
              name="kind"
              value={k}
              checked={kind === k}
              onChange={() => setKind(k)}
              className="size-4"
            />
            {t(`kind.${k}`)}
          </label>
        ))}
      </fieldset>

      <div className="flex flex-wrap items-start gap-3">
        <FormField
          id="exc-start-date"
          name="startDate"
          label={kind === "LEAVE" ? t("firstDay") : t("date")}
          hint="DD/MM/YYYY"
          requiredLabel={t("required")}
          error={err("startDate")}
          className="w-40"
        >
          {(p) => <DateInput {...p} defaultValue={values.startDate ?? ""} />}
        </FormField>
        {kind === "LEAVE" && (
          <FormField
            id="exc-end-date"
            name="endDate"
            label={t("lastDay")}
            hint={t("lastDayHint")}
            error={err("endDate")}
            className="w-48"
          >
            {(p) => <DateInput {...p} defaultValue={values.endDate ?? ""} />}
          </FormField>
        )}
      </div>

      {kind === "LEAVE" && (
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="wholeDay"
            checked={wholeDay}
            onChange={(e) => setWholeDay(e.target.checked)}
            className="size-4"
          />
          {t("wholeDay")}
        </label>
      )}

      {showTimes && (
        <div className="flex flex-wrap items-start gap-3">
          <FormField id="exc-start" name="startMinute" label={t("from")} error={err("startMinute")} className="w-32">
            {(p) => (
              <select {...p} defaultValue={values.startMinute || "540"} className={selectClass}>
                {times.slice(0, -1).map((m) => (
                  <option key={m} value={m}>
                    {formatMinutes(m)}
                  </option>
                ))}
              </select>
            )}
          </FormField>
          <FormField id="exc-end" name="endMinute" label={t("to")} error={err("endMinute")} className="w-32">
            {(p) => (
              <select {...p} defaultValue={values.endMinute || "1020"} className={selectClass}>
                {times.slice(1).map((m) => (
                  <option key={m} value={m}>
                    {formatMinutes(m)}
                  </option>
                ))}
              </select>
            )}
          </FormField>
        </div>
      )}

      <FormField id="exc-note" name="note" label={t("note")} hint={t("noteHint")} error={err("note")} className="max-w-md">
        {(p) => <Input {...p} defaultValue={values.note ?? ""} autoComplete="off" />}
      </FormField>

      {/* New leave covers existing appointments: list them, ask to confirm. */}
      {state.conflicts && state.conflicts.length > 0 && (
        <div className="flex flex-col gap-2 rounded-md border border-amber-400 bg-amber-50 p-3 text-sm text-amber-950 dark:bg-amber-950/30 dark:text-amber-100">
          <p className="font-medium">{t("leaveConflictsTitle", { count: state.conflicts.length })}</p>
          <ul className="flex flex-col gap-1">
            {state.conflicts.map((c) => (
              <li key={c.id}>
                <Link href={`/calendar/appointments/${c.id}`} target="_blank" className="underline underline-offset-4">
                  {c.date} {c.time} · {c.patient}
                </Link>
              </li>
            ))}
          </ul>
          <label className="flex items-start gap-2 font-medium">
            <input type="checkbox" name="conflictsOk" className="mt-0.5 size-4" />
            {t("leaveConflictsConfirm")}
          </label>
        </div>
      )}

      <div>
        <Button type="submit" disabled={pending}>
          {pending ? tCommon("saving") : kind === "LEAVE" ? t("addLeaveButton") : t("addExtraButton")}
        </Button>
      </div>
      {state.formError && <p className="text-sm text-destructive">{t(`exceptionErrors.${state.formError}`)}</p>}
    </form>
  );
}
