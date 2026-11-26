"use client";
// "Record payment" on an invoice: the amount (starts as what's still owed;
// lower it for a part payment), how it was paid, and an optional note.

import { ReceiptText } from "lucide-react";
import { Notice } from "@/components/notice";
import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import { Alert, AlertDescription } from "@/components/ui/alert";
import Link from "next/link";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatKyat } from "@/lib/money";
import { PAYMENT_METHODS, receiptLabel } from "@/lib/payments/payments";
import type { PaymentFormState } from "../actions";

type Props = {
  action: (prev: PaymentFormState, formData: FormData) => Promise<PaymentFormState>;
  due: number;
};

export function PaymentForm({ action, due }: Props) {
  const t = useTranslations("payments");
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <div className="flex flex-col gap-3">
      {/* Just recorded: say so, with its receipt right there. */}
      {state.saved && (
        <Notice>
          <span>{t("recorded", { receipt: receiptLabel(state.saved.receiptNumber) })}</span>
          <Link href={`/receipts/${state.saved.id}`} target="_blank" className={buttonVariants({ size: "sm", className: "ml-auto" })}>
            <ReceiptText aria-hidden /> {t("printReceipt")}
          </Link>
        </Notice>
      )}
      {due > 0 && (
        // A new key after each payment starts the form fresh (with the new amount owed).
        <Fields key={`${state.savedCount ?? 0}-${due}`} state={state} formAction={formAction} pending={pending} due={due} />
      )}
    </div>
  );
}

function Fields({
  state,
  formAction,
  pending,
  due,
}: {
  state: PaymentFormState;
  formAction: (formData: FormData) => void;
  pending: boolean;
  due: number;
}) {
  const t = useTranslations("payments");
  const tMethod = useTranslations("paymentMethod");
  const tErr = useTranslations("paymentErrors");
  const tCommon = useTranslations("common");
  const tMoney = useTranslations("bookingTypes");
  const values = state.values;
  const [method, setMethod] = useState(values?.method ?? "");
  const errors = state.errors ?? {};

  return (
    <form action={formAction} noValidate className="flex flex-col gap-3 rounded-lg border p-3">
      <p className="text-sm font-medium">{t("record")}</p>
      {state.formError && (
        <Alert variant="destructive">
          <AlertDescription>{t(`formErrors.${state.formError}`)}</AlertDescription>
        </Alert>
      )}
      <div className="flex flex-col gap-1">
        <label htmlFor="pay-amount" className="text-sm">
          {t("amount")}
        </label>
        <div className="flex items-center gap-2">
          <Input
            id="pay-amount"
            name="amount"
            defaultValue={values?.amount ?? formatKyat(due)}
            inputMode="numeric"
            autoComplete="off"
            aria-invalid={errors.amount ? true : undefined}
            className="w-44"
          />
          <span className="text-sm text-muted-foreground">{tMoney("currency")}</span>
          <span className="text-xs text-muted-foreground">{t("amountHint", { due: formatKyat(due) })}</span>
        </div>
        {errors.amount && <p className="text-sm text-destructive">{tErr(errors.amount)}</p>}
      </div>

      {/* How it was paid: one button per method. */}
      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1 text-sm">{t("method")}</legend>
        <input type="hidden" name="method" value={method} />
        <div className="flex flex-wrap gap-2">
          {PAYMENT_METHODS.map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={method === m}
              onClick={() => setMethod(m)}
              className={`rounded-lg border px-3 py-1.5 text-sm ${
                method === m ? "border-foreground bg-foreground text-background" : "hover:bg-muted"
              }`}
            >
              {tMethod(m)}
            </button>
          ))}
        </div>
        {errors.method && <p className="text-sm text-destructive">{tErr(errors.method)}</p>}
      </fieldset>

      <div className="flex flex-col gap-1">
        <label htmlFor="pay-note" className="text-sm">
          {t("note")} <span className="text-xs text-muted-foreground">({t("optional")})</span>
        </label>
        <Input
          id="pay-note"
          name="note"
          defaultValue={values?.note ?? ""}
          placeholder={t("notePlaceholder")}
          autoComplete="off"
          aria-invalid={errors.note ? true : undefined}
          className="max-w-md"
        />
        {errors.note && <p className="text-sm text-destructive">{tErr(errors.note)}</p>}
      </div>

      <div>
        <Button type="submit" disabled={pending || !method}>
          {pending ? tCommon("saving") : t("recordButton")}
        </Button>
        {!method && <span className="ml-3 text-xs text-muted-foreground">{t("chooseMethod")}</span>}
      </div>
    </form>
  );
}
