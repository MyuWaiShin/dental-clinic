"use client";
// The invoice form, for a new invoice and for changing one. One row per line
// (description, quantity, price; the amount is worked out), "+ Add item"
// from a booking type or typed in, a discount on the whole invoice, and the
// totals, updated while typing. For a range-priced treatment the price must
// be typed in; a price outside the usual range needs ticking "I've checked".

import { X } from "lucide-react";
import Link from "next/link";
import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { selectClass } from "@/components/form-field";
import { formatKyat, parseKyat } from "@/lib/money";
import { priceText, type PriceInfo } from "@/lib/booking-types/price";
import { computeTotals, type Discount } from "@/lib/invoices/totals";
import type { InvoiceFormValues, ItemValues } from "@/lib/invoices/validation";
import type { InvoiceFormState } from "@/lib/invoices/form-state";

export type BookingTypeChoice = PriceInfo & { id: string; name: string };

/** Common extra items offered in "+ Add item" (name filled in, price typed). */
const COMMON_EXTRAS = ["xray", "medication"] as const;

type Props = {
  action: (prev: InvoiceFormState, formData: FormData) => Promise<InvoiceFormState>;
  bookingTypes: BookingTypeChoice[];
  initialValues: InvoiceFormValues;
  /** Booking types on existing lines that are no longer offered: their usual price, not offered in "+ Add item" */
  otherTypes?: BookingTypeChoice[];
  /** The usual price of the appointment's own treatment (as it was booked) */
  appointmentPrice?: PriceInfo & { bookingTypeId: string };
  /** For edits: when the invoice was last saved */
  version?: string;
  cancelHref: string;
  submitLabel: string;
  /** Opened from the Today screen: passed on so "back" still leads there after saving */
  from?: string;
};

export function InvoiceForm(props: Props) {
  const [state, formAction, pending] = useActionState(props.action, {});
  return <Fields key={JSON.stringify(state)} {...props} state={state} formAction={formAction} pending={pending} />;
}

type Row = ItemValues & { key: number };

function Fields({
  bookingTypes,
  otherTypes = [],
  initialValues,
  appointmentPrice,
  version,
  cancelHref,
  submitLabel,
  from,
  state,
  formAction,
  pending,
}: Props & { state: InvoiceFormState; formAction: (formData: FormData) => void; pending: boolean }) {
  const t = useTranslations("invoiceForm");
  const tTypes = useTranslations("bookingTypes");
  const tErr = useTranslations("invoiceErrors");
  const tCommon = useTranslations("common");
  const values = state.values ?? initialValues;

  const [rows, setRows] = useState<Row[]>(() => values.items.map((r, i) => ({ ...r, key: i })));
  const [nextKey, setNextKey] = useState(values.items.length);
  const [discountKind, setDiscountKind] = useState(values.discountKind || "none");
  const [discountValue, setDiscountValue] = useState(values.discountValue);
  const itemErrors = state.errors?.items ?? {};

  /** The usual price for a row's booking type (the appointment's own as booked). */
  const priceFor = (bookingTypeId: string): PriceInfo | null => {
    if (appointmentPrice && appointmentPrice.bookingTypeId === bookingTypeId) return appointmentPrice;
    return bookingTypes.find((b) => b.id === bookingTypeId) ?? otherTypes.find((b) => b.id === bookingTypeId) ?? null;
  };
  const update = (key: number, patch: Partial<ItemValues>) =>
    setRows(rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  /** Adds a line: from a booking type, a common extra (e.g. X-ray), or empty to type in. */
  const addRow = (bookingTypeId: string, description = "") => {
    const type = bookingTypes.find((b) => b.id === bookingTypeId);
    setRows([
      ...rows,
      {
        key: nextKey,
        itemId: "",
        bookingTypeId: type?.id ?? "",
        description: type?.name ?? description,
        quantity: "1",
        // A fixed price is filled in; a range price must be typed.
        unitPrice: type && type.priceKind === "FIXED" ? formatKyat(type.priceMin) : "",
        rangeOk: "",
      },
    ]);
    setNextKey(nextKey + 1);
  };

  // Live totals (the server works them out again when saving).
  const lines = rows.map((r) => {
    const q = /^\d{1,2}$/.test(r.quantity.trim()) ? Number(r.quantity.trim()) : 0;
    const p = parseKyat(r.unitPrice);
    return { quantity: q, unitPrice: p.ok ? p.value : 0 };
  });
  let discount: Discount = { kind: "none" };
  if (discountKind === "amount") {
    const p = parseKyat(discountValue);
    if (p.ok) discount = { kind: "amount", amount: p.value };
  } else if (discountKind === "percent" && /^\d{1,3}$/.test(discountValue.trim())) {
    discount = { kind: "percent", percent: Math.min(Number(discountValue.trim()), 100) };
  }
  const totals = computeTotals(lines, discount);
  const amount = (n: number) => tTypes("amount", { amount: formatKyat(n) });

  return (
    <form action={formAction} noValidate className="flex max-w-3xl flex-col gap-5">
      {version && <input type="hidden" name="version" value={version} />}
      {from && <input type="hidden" name="from" value={from} />}

      {state.formError && (
        <Alert variant="destructive">
          <AlertDescription>
            {t(`formErrors.${state.formError}`)}{" "}
            {state.existingInvoiceId && (
              <Link href={`/invoices/${state.existingInvoiceId}`} className="underline underline-offset-4">
                {t("openExisting")}
              </Link>
            )}
          </AlertDescription>
        </Alert>
      )}
      {(state.errors?.items || state.errors?.discount || state.errors?.discountReason) && (
        <Alert variant="destructive">
          <AlertDescription>{t("fixErrors")}</AlertDescription>
        </Alert>
      )}
      {state.errors?.form && (
        <Alert variant="destructive">
          <AlertDescription>{tErr(state.errors.form)}</AlertDescription>
        </Alert>
      )}

      {/* The lines */}
      <section className="flex flex-col gap-2">
        <div className="hidden grid-cols-[1fr_4.5rem_9rem_8rem_2rem] gap-2 px-1 text-xs font-medium text-muted-foreground sm:grid">
          <span>{t("description")}</span>
          <span>{t("quantity")}</span>
          <span>{t("unitPrice")}</span>
          <span className="text-right">{t("amount")}</span>
          <span />
        </div>
        {rows.map((r, i) => {
          const e = itemErrors[i] ?? {};
          const usual = r.bookingTypeId ? priceFor(r.bookingTypeId) : null;
          const typed = parseKyat(r.unitPrice);
          const outside =
            usual?.priceKind === "RANGE" &&
            typed.ok &&
            (typed.value < usual.priceMin || (usual.priceMax !== null && typed.value > usual.priceMax));
          return (
            <div key={r.key} className="flex flex-col gap-1 rounded-lg border p-2 sm:border-0 sm:p-0">
              <input type="hidden" name="itemId" value={r.itemId} />
              <input type="hidden" name="bookingTypeId" value={r.bookingTypeId} />
              <input type="hidden" name="rangeOk" value={outside ? r.rangeOk : ""} />
              <div className="grid grid-cols-[1fr_4.5rem] gap-2 sm:grid-cols-[1fr_4.5rem_9rem_8rem_2rem] sm:items-center">
                <Input
                  name="description"
                  value={r.description}
                  onChange={(ev) => update(r.key, { description: ev.target.value })}
                  aria-label={t("description")}
                  aria-invalid={e.description ? true : undefined}
                  placeholder={t("descriptionPlaceholder")}
                  autoComplete="off"
                />
                <Input
                  name="quantity"
                  value={r.quantity}
                  onChange={(ev) => update(r.key, { quantity: ev.target.value })}
                  aria-label={t("quantity")}
                  aria-invalid={e.quantity ? true : undefined}
                  inputMode="numeric"
                  autoComplete="off"
                />
                <Input
                  name="unitPrice"
                  value={r.unitPrice}
                  onChange={(ev) => update(r.key, { unitPrice: ev.target.value, rangeOk: "" })}
                  aria-label={t("unitPrice")}
                  aria-invalid={e.unitPrice ? true : undefined}
                  inputMode="numeric"
                  autoComplete="off"
                  placeholder={usual?.priceKind === "RANGE" ? t("typePrice") : "0"}
                />
                <span className="text-right text-sm tabular-nums">
                  {amount(lines[i].quantity * lines[i].unitPrice)}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label={t("removeLine")}
                  onClick={() => setRows(rows.filter((x) => x.key !== r.key))}
                >
                  <X aria-hidden />
                </Button>
              </div>
              {/* The usual price of a range-priced treatment, and confirming a price outside it. */}
              {usual?.priceKind === "RANGE" && (
                <p className="text-xs text-muted-foreground">
                  {t("usualPrice", {
                    price: (() => {
                      const p = priceText(usual);
                      return tTypes(p.key, p.values);
                    })(),
                  })}
                </p>
              )}
              {outside && (
                <label className="flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={r.rangeOk === "on"}
                    onChange={(ev) => update(r.key, { rangeOk: ev.target.checked ? "on" : "" })}
                    className="size-4"
                  />
                  {t("rangeOk")}
                </label>
              )}
              {(e.description || e.quantity || e.unitPrice) && (
                <p className="text-sm text-destructive">{tErr(e.unitPrice ?? e.quantity ?? e.description!)}</p>
              )}
            </div>
          );
        })}

        {/* Add a line: from a booking type (name and price filled in), or typed in. */}
        <div>
          <select
            aria-label={t("addItem")}
            value=""
            onChange={(ev) => {
              const v = ev.target.value;
              if (!v) return;
              if (v === "other") addRow("");
              // A common extra: its name filled in, the price typed (it varies).
              else if (v.startsWith("extra:")) addRow("", t(`extras.${v.slice(6)}`));
              else addRow(v);
            }}
            className={`${selectClass} w-auto`}
          >
            <option value="">+ {t("addItem")}</option>
            <optgroup label={t("addTreatments")}>
              {bookingTypes.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </optgroup>
            <optgroup label={t("addExtras")}>
              {COMMON_EXTRAS.map((x) => (
                <option key={x} value={`extra:${x}`}>
                  {t(`extras.${x}`)}
                </option>
              ))}
              <option value="other">{t("addOther")}</option>
            </optgroup>
          </select>
        </div>
      </section>

      {/* Discount on the whole invoice */}
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium">{t("discount")}</legend>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {(["none", "amount", "percent"] as const).map((k) => (
            <label key={k} className="flex items-center gap-2 text-sm">
              <input
                type="radio"
                name="discountKind"
                value={k}
                checked={discountKind === k}
                onChange={() => setDiscountKind(k)}
                className="size-4"
              />
              {t(`discountKind.${k}`)}
            </label>
          ))}
        </div>
        {discountKind !== "none" && (
          <div className="flex flex-wrap items-start gap-3">
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-2">
                <Input
                  name="discountValue"
                  value={discountValue}
                  onChange={(ev) => setDiscountValue(ev.target.value)}
                  aria-label={t("discountValue")}
                  aria-invalid={state.errors?.discount ? true : undefined}
                  inputMode="numeric"
                  autoComplete="off"
                  className="w-36"
                />
                <span className="text-sm text-muted-foreground">{discountKind === "percent" ? "%" : tTypes("currency")}</span>
              </div>
              {state.errors?.discount && <p className="text-sm text-destructive">{tErr(state.errors.discount)}</p>}
            </div>
            <div className="flex min-w-60 flex-1 flex-col gap-1">
              <Input
                name="discountReason"
                defaultValue={values.discountReason}
                aria-label={t("discountReason")}
                aria-invalid={state.errors?.discountReason ? true : undefined}
                placeholder={t("discountReasonPlaceholder")}
                autoComplete="off"
              />
              {state.errors?.discountReason && (
                <p className="text-sm text-destructive">{tErr(state.errors.discountReason)}</p>
              )}
            </div>
          </div>
        )}
      </fieldset>

      {/* Totals */}
      <dl className="ml-auto grid w-full max-w-xs grid-cols-[1fr_auto] gap-x-6 gap-y-1 rounded-lg border p-3 text-sm tabular-nums">
        <dt className="text-muted-foreground">{t("subtotal")}</dt>
        <dd className="text-right">{amount(totals.subtotal)}</dd>
        {totals.discountAmount > 0 && (
          <>
            <dt className="text-muted-foreground">
              {t("discount")}
              {totals.discountPercent !== null && ` (${totals.discountPercent}%)`}
            </dt>
            <dd className="text-right">− {amount(totals.discountAmount)}</dd>
          </>
        )}
        <dt className="border-t pt-1 font-semibold">{t("total")}</dt>
        <dd className="border-t pt-1 text-right font-semibold">{amount(Math.max(totals.total, 0))}</dd>
      </dl>

      <div className="flex gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? tCommon("saving") : submitLabel}
        </Button>
        <Link href={cancelHref} className={buttonVariants({ variant: "outline" })}>
          {tCommon("cancel")}
        </Link>
      </div>
    </form>
  );
}
