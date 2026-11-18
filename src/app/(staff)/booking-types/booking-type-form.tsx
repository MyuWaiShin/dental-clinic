"use client";
// The booking-type form, used for "New booking type" and "Edit" (admin only).

import Link from "next/link";
import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField, selectClass } from "@/components/form-field";
import { CALENDAR_COLORS } from "@/lib/dentists/colors";
import { DURATION_CHOICES, durationKey, splitDuration } from "@/lib/booking-types/durations";
import type { BookingTypeFormState } from "@/lib/booking-types/form-state";
import type { BookingTypeField, BookingTypeFormValues } from "@/lib/booking-types/validation";

type Props = {
  action: (prev: BookingTypeFormState, formData: FormData) => Promise<BookingTypeFormState>;
  dentists: { id: string; name: string; color: string; active: boolean }[];
  initialValues?: BookingTypeFormValues;
  /** For edits: when the record was last saved (guards against overwriting). */
  version?: string;
};

const EMPTY: BookingTypeFormValues = {
  name: "",
  durationMinutes: "30",
  priceKind: "FIXED",
  priceMin: "",
  priceMax: "",
  color: "",
  active: "on",
  restricted: "any",
  dentistIds: [],
};

export function BookingTypeForm({ action, dentists, initialValues = EMPTY, version }: Props) {
  const [state, formAction, pending] = useActionState(action, {});
  // A new key after each answer from the server shows the values it sent back.
  return (
    <Fields
      key={JSON.stringify(state)}
      state={state}
      formAction={formAction}
      pending={pending}
      dentists={dentists}
      values={state.values ?? initialValues}
      version={version}
    />
  );
}

function Fields({
  state,
  formAction,
  pending,
  dentists,
  values,
  version,
}: {
  state: BookingTypeFormState;
  formAction: (formData: FormData) => void;
  pending: boolean;
  dentists: Props["dentists"];
  values: BookingTypeFormValues;
  version?: string;
}) {
  const t = useTranslations("bookingTypeForm");
  const tTypes = useTranslations("bookingTypes");
  const tErr = useTranslations("fieldErrors");
  const tColor = useTranslations("colors");
  const tCommon = useTranslations("common");
  const errors = state.errors ?? {};
  const err = (f: BookingTypeField) => (errors[f] ? tErr(errors[f]) : undefined);
  const [restricted, setRestricted] = useState(values.restricted === "some" ? "some" : "any");
  const [priceKind, setPriceKind] = useState<"FIXED" | "RANGE">(values.priceKind === "RANGE" ? "RANGE" : "FIXED");

  return (
    <form action={formAction} noValidate className="flex max-w-2xl flex-col gap-5">
      {version && <input type="hidden" name="version" value={version} />}

      {state.formError && (
        <Alert variant="destructive">
          <AlertDescription>{t(`formErrors.${state.formError}`)}</AlertDescription>
        </Alert>
      )}
      {Object.keys(errors).length > 0 && (
        <Alert variant="destructive">
          <AlertDescription>{t("fixErrors")}</AlertDescription>
        </Alert>
      )}

      <FormField id="name" label={t("name")} hint={t("nameHint")} requiredLabel={t("required")} error={err("name")}>
        {(p) => <Input {...p} defaultValue={values.name} autoComplete="off" autoFocus />}
      </FormField>

      <div className="flex flex-wrap items-start gap-4">
        <FormField
          id="durationMinutes"
          label={t("duration")}
          requiredLabel={t("required")}
          error={err("durationMinutes")}
          className="w-44"
        >
          {(p) => (
            <select {...p} defaultValue={values.durationMinutes} className={selectClass}>
              {DURATION_CHOICES.map((m) => (
                <option key={m} value={m}>
                  {tTypes(durationKey(m), splitDuration(m))}
                </option>
              ))}
            </select>
          )}
        </FormField>
      </div>

      {/* Price: one fixed amount, or a range ("from", and an optional "to"). */}
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1.5 flex items-center gap-2 text-sm font-medium">
          {t("price")}
          <span className="text-xs font-normal text-muted-foreground">({t("required")})</span>
        </legend>
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          {(["FIXED", "RANGE"] as const).map((kind) => (
            <label key={kind} className="flex items-center gap-2 text-sm">
              <input
                type="radio"
                name="priceKind"
                value={kind}
                checked={priceKind === kind}
                onChange={() => setPriceKind(kind)}
                className="size-4"
              />
              {t(`priceKind.${kind}`)}
            </label>
          ))}
        </div>
        <div className="flex flex-wrap items-start gap-4">
          <FormField
            id="priceMin"
            label={priceKind === "RANGE" ? t("priceFrom") : t("priceFixed")}
            hint={t("priceHint")}
            error={err("priceMin")}
            className="w-56"
          >
            {(p) => (
              <div className="flex items-center gap-2">
                <Input {...p} defaultValue={values.priceMin} inputMode="numeric" autoComplete="off" placeholder="25,000" />
                <span className="text-sm text-muted-foreground">{tTypes("currency")}</span>
              </div>
            )}
          </FormField>
          {priceKind === "RANGE" && (
            <FormField id="priceMax" label={t("priceTo")} hint={t("priceToHint")} error={err("priceMax")} className="w-56">
              {(p) => (
                <div className="flex items-center gap-2">
                  <Input {...p} defaultValue={values.priceMax} inputMode="numeric" autoComplete="off" placeholder="4,000,000" />
                  <span className="text-sm text-muted-foreground">{tTypes("currency")}</span>
                </div>
              )}
            </FormField>
          )}
        </div>
      </fieldset>

      {/* Colour: a row of swatches. Each one is a radio button with its name. */}
      <fieldset
        className="flex flex-col gap-2"
        aria-invalid={errors.color ? true : undefined}
        aria-describedby={errors.color ? "color-error" : undefined}
      >
        <legend className="mb-1.5 flex items-center gap-2 text-sm font-medium">
          {t("color")}
          <span className="text-xs font-normal text-muted-foreground">({t("required")})</span>
        </legend>
        <div className="flex flex-wrap gap-2">
          {CALENDAR_COLORS.map((c) => (
            <label
              key={c.key}
              className="flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-sm has-checked:border-foreground has-checked:ring-2 has-checked:ring-foreground/30 has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
            >
              <input type="radio" name="color" value={c.value} defaultChecked={values.color === c.value} className="sr-only" />
              <span aria-hidden className="size-4 rounded-full" style={{ backgroundColor: c.value }} />
              {tColor(c.key)}
            </label>
          ))}
        </div>
        {errors.color && (
          <p id="color-error" className="text-sm text-destructive">
            {err("color")}
          </p>
        )}
      </fieldset>

      {/* Who can do it: any dentist, or only the ticked ones. */}
      <fieldset className="flex flex-col gap-2" aria-describedby={errors.dentistIds ? "dentists-error" : undefined}>
        <legend className="mb-1.5 text-sm font-medium">{t("whoCanDo")}</legend>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="radio"
            name="restricted"
            value="any"
            checked={restricted === "any"}
            onChange={() => setRestricted("any")}
            className="size-4"
          />
          {t("anyDentist")}
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="radio"
            name="restricted"
            value="some"
            checked={restricted === "some"}
            onChange={() => setRestricted("some")}
            className="size-4"
          />
          {t("someDentists")}
        </label>
        {restricted === "some" && (
          <div className="ml-6 flex flex-col gap-2">
            {dentists.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("noDentists")}</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {dentists.map((d) => (
                  <label
                    key={d.id}
                    className="flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-sm has-checked:border-foreground has-checked:bg-muted"
                  >
                    <input
                      type="checkbox"
                      name="dentistId"
                      value={d.id}
                      defaultChecked={values.dentistIds.includes(d.id)}
                      className="size-4"
                    />
                    <span aria-hidden className="size-2.5 rounded-full" style={{ backgroundColor: d.color }} />
                    {d.name}
                    {!d.active && <span className="text-xs text-muted-foreground">({tTypes("inactiveDentist")})</span>}
                  </label>
                ))}
              </div>
            )}
          </div>
        )}
        {errors.dentistIds && (
          <p id="dentists-error" className="text-sm text-destructive">
            {err("dentistIds")}
          </p>
        )}
      </fieldset>

      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="active" defaultChecked={values.active === "on"} className="mt-0.5 size-4" />
        <span>
          <span className="font-medium">{t("active")}</span>
          <span className="block text-muted-foreground">{t("activeHint")}</span>
        </span>
      </label>

      <div className="flex gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? tCommon("saving") : tCommon("save")}
        </Button>
        <Link href="/booking-types" className={buttonVariants({ variant: "outline" })}>
          {tCommon("cancel")}
        </Link>
      </div>
    </form>
  );
}
