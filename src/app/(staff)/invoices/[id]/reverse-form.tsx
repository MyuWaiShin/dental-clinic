"use client";
// "Reverse" on a payment: asks why (required), then adds a matching minus
// entry. The payment itself stays, crossed through.

import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ReverseState } from "../actions";

type Props = {
  action: (prev: ReverseState, formData: FormData) => Promise<ReverseState>;
  label: string;
};

export function ReverseForm({ action, label }: Props) {
  const t = useTranslations("payments");
  const tCommon = useTranslations("common");
  const [state, formAction, pending] = useActionState(action, {});
  const [open, setOpen] = useState(Boolean(state.error));

  if (!open) {
    return (
      <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(true)} aria-label={label}>
        {t("reverse")}
      </Button>
    );
  }
  return (
    <form action={formAction} noValidate className="flex w-full flex-col gap-2 rounded-md border border-dashed p-2">
      <p className="text-xs text-muted-foreground">{t("reverseNote")}</p>
      <div className="flex flex-wrap items-center gap-2">
        <Input
          name="reason"
          defaultValue={state.reason ?? ""}
          placeholder={t("reverseReason")}
          aria-label={t("reverseReason")}
          aria-invalid={state.error === "required" || state.error === "tooLong" ? true : undefined}
          autoComplete="off"
          autoFocus
          className="min-w-56 flex-1"
        />
        <Button type="submit" variant="destructive" size="sm" disabled={pending}>
          {pending ? tCommon("saving") : t("reverseConfirm")}
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={() => setOpen(false)} disabled={pending}>
          {tCommon("cancel")}
        </Button>
      </div>
      {state.error && <p className="text-sm text-destructive">{t(`reverseErrors.${state.error}`)}</p>}
    </form>
  );
}
