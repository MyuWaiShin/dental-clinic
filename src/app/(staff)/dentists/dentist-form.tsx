"use client";
// The dentist form, used for "New dentist" and "Edit dentist" (admin only).

import Link from "next/link";
import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/form-field";
import { DENTIST_COLORS } from "@/lib/dentists/colors";
import type { DentistFormState } from "@/lib/dentists/form-state";
import type { DentistField } from "@/lib/dentists/validation";

type Props = {
  action: (prev: DentistFormState, formData: FormData) => Promise<DentistFormState>;
  initialValues?: Partial<Record<DentistField, string>>;
  /** For edits: when the record was last saved (guards against overwriting). */
  version?: string;
  cancelHref: string;
};

export function DentistForm({ action, initialValues = { active: "on" }, version, cancelHref }: Props) {
  const t = useTranslations("dentistForm");
  const tErr = useTranslations("fieldErrors");
  const tColor = useTranslations("colors");
  const tCommon = useTranslations("common");
  const [state, formAction, pending] = useActionState(action, {});

  const values = state.values ?? initialValues;
  const errors = state.errors ?? {};
  const err = (f: DentistField) => (errors[f] ? tErr(errors[f]) : undefined);

  return (
    <form key={JSON.stringify(state)} action={formAction} noValidate className="flex max-w-2xl flex-col gap-5">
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
        {(p) => <Input {...p} defaultValue={values.name ?? ""} autoComplete="off" autoFocus />}
      </FormField>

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
          {DENTIST_COLORS.map((c) => (
            <label
              key={c.key}
              className="flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-sm has-checked:border-foreground has-checked:ring-2 has-checked:ring-foreground/30 has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
            >
              <input
                type="radio"
                name="color"
                value={c.value}
                defaultChecked={values.color === c.value}
                className="sr-only"
              />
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

      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="active" defaultChecked={values.active === "on"} className="mt-0.5 size-4" />
        <span>
          <span className="font-medium">{t("active")}</span>
          <span className="block text-muted-foreground">{t("activeHint")}</span>
        </span>
      </label>

      {/* Made inactive while they still have upcoming appointments. */}
      {state.upcomingCount !== undefined && state.upcomingCount > 0 && (
        <div className="flex flex-col gap-2 rounded-md border border-amber-400 bg-amber-50 p-3 text-sm text-amber-950 dark:bg-amber-950/30 dark:text-amber-100">
          <p className="font-medium">{t("inactiveWarning", { count: state.upcomingCount })}</p>
          <label className="flex items-start gap-2 font-medium">
            <input type="checkbox" name="inactiveOk" className="mt-0.5 size-4" />
            {t("inactiveConfirm")}
          </label>
        </div>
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
