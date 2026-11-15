"use client";
// Admin only: add weekly working hours, on one or several weekdays at once.

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { FormField, selectClass } from "@/components/form-field";
import { formatMinutes, timeChoices } from "@/lib/dentists/schedule";
import type { ShiftFormState } from "@/lib/dentists/form-state";

type Props = {
  action: (prev: ShiftFormState, formData: FormData) => Promise<ShiftFormState>;
};

const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7] as const;

export function ShiftForm({ action }: Props) {
  const t = useTranslations("dentist");
  const tDay = useTranslations("weekday");
  const tErr = useTranslations("fieldErrors");
  const [state, formAction, pending] = useActionState(action, {});
  const errors = state.errors ?? {};
  const times = timeChoices();

  return (
    // A new key after each save clears the form.
    <form key={state.savedCount ?? 0} action={formAction} noValidate className="flex flex-col gap-3">
      <p className="text-sm font-medium">{t("addShift")}</p>

      <fieldset aria-describedby={errors.weekdays ? "weekday-error" : undefined}>
        <legend className="mb-1.5 text-sm">{t("shiftDays")}</legend>
        <div className="flex flex-wrap gap-2">
          {WEEKDAYS.map((d) => (
            <label
              key={d}
              className="flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-sm has-checked:border-foreground has-checked:bg-muted"
            >
              <input type="checkbox" name="weekday" value={d} className="size-4" />
              {tDay(`short.${d}`)}
            </label>
          ))}
        </div>
        {errors.weekdays && (
          <p id="weekday-error" className="mt-1.5 text-sm text-destructive">
            {tErr(errors.weekdays)}
          </p>
        )}
      </fieldset>

      <div className="flex flex-wrap items-start gap-3">
        <FormField
          id="shift-start"
          name="startMinute"
          label={t("from")}
          error={errors.startMinute && tErr(errors.startMinute)}
          className="w-32"
        >
          {(p) => (
            <select {...p} defaultValue="540" className={selectClass}>
              {times.slice(0, -1).map((m) => (
                <option key={m} value={m}>
                  {formatMinutes(m)}
                </option>
              ))}
            </select>
          )}
        </FormField>
        <FormField
          id="shift-end"
          name="endMinute"
          label={t("to")}
          error={errors.endMinute && tErr(errors.endMinute)}
          className="w-32"
        >
          {(p) => (
            <select {...p} defaultValue="1020" className={selectClass}>
              {times.slice(1).map((m) => (
                <option key={m} value={m}>
                  {formatMinutes(m)}
                </option>
              ))}
            </select>
          )}
        </FormField>
        <Button type="submit" disabled={pending} className="mt-5">
          {pending ? t("adding") : t("addShiftButton")}
        </Button>
      </div>

      {state.overlapDays && (
        <p className="text-sm text-destructive">
          {t("shiftOverlap", { days: state.overlapDays.map((d) => tDay(`long.${d}`)).join(", ") })}
        </p>
      )}
      {state.formError && <p className="text-sm text-destructive">{t(`shiftErrors.${state.formError}`)}</p>}
    </form>
  );
}
