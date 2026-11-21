"use client";
// The Clinic details form (admin only): name, address, phone, receipt message.

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormField } from "@/components/form-field";
import type { ClinicField, ClinicValues } from "@/lib/clinic/validation";
import type { ClinicFormState } from "./actions";

type Props = {
  action: (prev: ClinicFormState, formData: FormData) => Promise<ClinicFormState>;
  initialValues: ClinicValues;
  version: string;
};

export function ClinicForm({ action, initialValues, version }: Props) {
  const t = useTranslations("clinic");
  const tErr = useTranslations("clinicErrors");
  const tCommon = useTranslations("common");
  const [state, formAction, pending] = useActionState(action, {});
  const values = state.values ?? initialValues;
  const err = (f: ClinicField) => (state.errors?.[f] ? tErr(state.errors[f]!) : undefined);

  return (
    <form key={JSON.stringify(state)} action={formAction} noValidate className="flex max-w-2xl flex-col gap-5">
      <input type="hidden" name="version" value={version} />
      {state.formError && (
        <Alert variant="destructive">
          <AlertDescription>{t(`formErrors.${state.formError}`)}</AlertDescription>
        </Alert>
      )}
      <FormField id="name" label={t("name")} hint={t("nameHint")} requiredLabel={t("required")} error={err("name")}>
        {(p) => <Input {...p} defaultValue={values.name} autoComplete="off" />}
      </FormField>
      <FormField id="address" label={t("address")} hint={t("addressHint")} error={err("address")}>
        {(p) => <Textarea {...p} defaultValue={values.address} rows={3} />}
      </FormField>
      <FormField id="phone" label={t("phone")} hint={t("phoneHint")} error={err("phone")}>
        {(p) => <Input {...p} defaultValue={values.phone} type="tel" autoComplete="off" />}
      </FormField>
      <FormField id="openingHours" label={t("openingHours")} hint={t("openingHoursHint")} error={err("openingHours")}>
        {(p) => <Input {...p} defaultValue={values.openingHours} autoComplete="off" />}
      </FormField>
      <FormField id="receiptFooter" label={t("receiptFooter")} hint={t("receiptFooterHint")} error={err("receiptFooter")}>
        {(p) => <Input {...p} defaultValue={values.receiptFooter} autoComplete="off" />}
      </FormField>
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? tCommon("saving") : tCommon("save")}
        </Button>
      </div>
    </form>
  );
}
