"use client";
// Admin only: add weekly working hours, on one or several weekdays at once,
// from a first day (today if empty) until: no end, a period, or a chosen date.

import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField, selectClass } from "@/components/form-field";
import { formatMinutes, isUntilChoice, periodEnd, timeChoices, UNTIL_CHOICES } from "@/lib/dentists/schedule";
import { formatCalendarDate, parseDayMonthYear, todayInClinic } from "@/lib/dates";
import type { ShiftFormState } from "@/lib/dentists/form-state";

type Props = {
  action: (prev: ShiftFormState, formData: FormData) => Promise<ShiftFormState>;
};

const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7] as const;

export function ShiftForm({ action }: Props) {
  const [state, formAction, pending] = useActionState(action, {});
  // A new key after each save clears the form.
  return <ShiftFormFields key={state.savedCount ?? 0} state={state} formAction={formAction} pending={pending} />;
}

function ShiftFormFields({
  state,
  formAction,
  pending,
}: {
  state: ShiftFormState;
  formAction: (formData: FormData) => void;
  pending: boolean;
}) {
  const t = useTranslations("dentist");
  const tDay = useTranslations("weekday");
  const tErr = useTranslations("fieldErrors");
  const errors = state.errors ?? {};
  const values = state.values;
  const times = timeChoices();

  // Kept in state so the "last day" line can update while choosing.
  const [validFrom, setValidFrom] = useState(values?.validFrom ?? "");
  const [until, setUntil] = useState(values?.until ?? "none");
  const [untilDate, setUntilDate] = useState(values?.untilDate ?? "");

  // Work out the last day the same way the server does, to show it before saving.
  const fromParsed = validFrom.trim() ? parseDayMonthYear(validFrom) : null;
  const start = fromParsed ? (fromParsed.ok ? fromParsed.date : null) : todayInClinic();
  let lastDay: Date | null = null;
  if (until === "date") {
    const p = untilDate.trim() ? parseDayMonthYear(untilDate) : null;
    lastDay = p?.ok ? p.date : null;
  } else if (start && isUntilChoice(until)) {
    lastDay = periodEnd(start, until);
  }

  return (
    <form action={formAction} noValidate className="flex flex-col gap-3">
      <p className="text-sm font-medium">{t("addShift")}</p>

      <fieldset aria-describedby={errors.weekdays ? "weekday-error" : undefined}>
        <legend className="mb-1.5 text-sm">{t("shiftDays")}</legend>
        <div className="flex flex-wrap gap-2">
          {WEEKDAYS.map((d) => (
            <label
              key={d}
              className="flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-sm has-checked:border-foreground has-checked:bg-muted"
            >
              <input
                type="checkbox"
                name="weekday"
                value={d}
                defaultChecked={values?.weekdays.includes(String(d))}
                className="size-4"
              />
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
            <select {...p} defaultValue={values?.startMinute ?? "540"} className={selectClass}>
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
            <select {...p} defaultValue={values?.endMinute ?? "1020"} className={selectClass}>
              {times.slice(1).map((m) => (
                <option key={m} value={m}>
                  {formatMinutes(m)}
                </option>
              ))}
            </select>
          )}
        </FormField>
      </div>

      <div className="flex flex-wrap items-start gap-3">
        <FormField
          id="shift-valid-from"
          name="validFrom"
          label={t("validFrom")}
          hint={t("validFromHint")}
          error={errors.validFrom && tErr(errors.validFrom)}
          className="w-40"
        >
          {(p) => (
            <Input
              {...p}
              value={validFrom}
              onChange={(e) => setValidFrom(e.target.value)}
              placeholder="DD/MM/YYYY"
              inputMode="numeric"
              autoComplete="off"
            />
          )}
        </FormField>
        <FormField
          id="shift-until"
          name="until"
          label={t("until")}
          error={errors.until && tErr(errors.until)}
          className="w-44"
        >
          {(p) => (
            <select {...p} value={until} onChange={(e) => setUntil(e.target.value)} className={selectClass}>
              {UNTIL_CHOICES.map((c) => (
                <option key={c} value={c}>
                  {t(`untilChoice.${c}`)}
                </option>
              ))}
            </select>
          )}
        </FormField>
        {until === "date" && (
          <FormField
            id="shift-until-date"
            name="untilDate"
            label={t("lastDay")}
            error={errors.untilDate && tErr(errors.untilDate)}
            className="w-40"
          >
            {(p) => (
              <Input
                {...p}
                value={untilDate}
                onChange={(e) => setUntilDate(e.target.value)}
                placeholder="DD/MM/YYYY"
                inputMode="numeric"
                autoComplete="off"
              />
            )}
          </FormField>
        )}
      </div>

      {/* What will be saved, in words, before pressing the button */}
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {start &&
          (until === "none"
            ? t("periodOpen", { start: formatCalendarDate(start) })
            : lastDay
              ? t("periodLimited", { start: formatCalendarDate(start), end: formatCalendarDate(lastDay) })
              : null)}
      </p>

      <div>
        <Button type="submit" disabled={pending}>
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
