"use client";
// "Cancel appointment": opens a small form asking for the reason (required),
// then cancels. The appointment stays in the records, marked Cancelled.

import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { CancelState } from "../../actions";

type Props = {
  action: (prev: CancelState, formData: FormData) => Promise<CancelState>;
  version: string;
};

export function CancelForm({ action, version }: Props) {
  const t = useTranslations("appointment");
  const tCommon = useTranslations("common");
  const [state, formAction, pending] = useActionState(action, {});
  const [open, setOpen] = useState(Boolean(state.error));

  if (!open) {
    return (
      <Button type="button" variant="destructive" onClick={() => setOpen(true)}>
        {t("cancel")}
      </Button>
    );
  }

  return (
    <form action={formAction} noValidate className="flex w-full max-w-xl flex-col gap-2 rounded-lg border p-3">
      <input type="hidden" name="version" value={version} />
      <label htmlFor="cancel-reason" className="text-sm font-medium">
        {t("cancelReason")}
      </label>
      <Textarea
        id="cancel-reason"
        name="reason"
        rows={2}
        defaultValue={state.reason ?? ""}
        placeholder={t("cancelReasonPlaceholder")}
        aria-invalid={state.error === "reasonRequired" || state.error === "reasonTooLong" ? true : undefined}
        autoFocus
      />
      {state.error && <p className="text-sm text-destructive">{t(`cancelErrors.${state.error}`)}</p>}
      <p className="text-xs text-muted-foreground">{t("cancelNote")}</p>
      <div className="flex gap-2">
        <Button type="submit" variant="destructive" disabled={pending}>
          {pending ? tCommon("saving") : t("cancelConfirm")}
        </Button>
        <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={pending}>
          {t("cancelKeep")}
        </Button>
      </div>
    </form>
  );
}
