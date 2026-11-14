"use client";
// Small form to add a medical alert to a patient.

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { AlertFormState } from "@/lib/patients/form-state";

type Props = {
  action: (prev: AlertFormState, formData: FormData) => Promise<AlertFormState>;
};

const selectClass =
  "h-8 rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20";

export function AlertForm({ action }: Props) {
  const t = useTranslations("patient");
  const tKind = useTranslations("alertKind");
  const tErr = useTranslations("fieldErrors");
  const [state, formAction, pending] = useActionState(action, {});
  const errors = state.errors ?? {};

  return (
    // A new key after each save clears the form for the next alert.
    <form key={state.savedCount ?? 0} action={formAction} noValidate className="flex flex-col gap-3">
      <p className="text-sm font-medium">{t("addAlert")}</p>
      <div className="flex flex-wrap items-start gap-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="alert-kind">{t("alertKind")}</Label>
          <select
            id="alert-kind"
            name="kind"
            defaultValue=""
            className={selectClass}
            aria-invalid={errors.kind ? true : undefined}
          >
            <option value="" disabled>
              {t("alertKindChoose")}
            </option>
            {(["ALLERGY", "CONDITION", "MEDICATION", "OTHER"] as const).map((k) => (
              <option key={k} value={k}>
                {tKind(k)}
              </option>
            ))}
          </select>
          {errors.kind && <p className="text-sm text-destructive">{tErr(errors.kind)}</p>}
        </div>
        <div className="flex min-w-64 flex-1 flex-col gap-1.5">
          <Label htmlFor="alert-details">{t("alertDetails")}</Label>
          <Input
            id="alert-details"
            name="details"
            placeholder={t("alertDetailsPlaceholder")}
            autoComplete="off"
            aria-invalid={errors.details ? true : undefined}
          />
          {errors.details && <p className="text-sm text-destructive">{tErr(errors.details)}</p>}
        </div>
        <Button type="submit" disabled={pending} className="mt-6">
          {pending ? t("alertAdding") : t("alertAdd")}
        </Button>
      </div>
      {state.formError && <p className="text-sm text-destructive">{t("alertSaveFailed")}</p>}
    </form>
  );
}
