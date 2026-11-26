// A printable receipt for one payment (or reversal): /receipts/<payment id>.
// "Paid so far" and "Remaining" are as of this receipt (payments up to and
// including its number), so reprinting it later shows the same figures.
// The menu and the buttons are hidden when printing.
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getStaff } from "@/lib/auth/staff";
import { getReceipt } from "@/lib/invoices/queries";
import { getClinicSettings } from "@/lib/clinic/settings";
import { getLogoVersion } from "@/lib/clinic/logo-store";
import { invoiceLabel } from "@/lib/invoices/totals";
import { receiptLabel } from "@/lib/payments/payments";
import { clinicDateAndMinute, formatCalendarDate, formatMoment } from "@/lib/dates";
import { formatKyat } from "@/lib/money";
import { patientLabel } from "@/lib/patients/format";
import { StaffHeader } from "@/components/staff-header";
import { buttonVariants } from "@/components/ui/button";
import { PrintButton } from "@/components/print-button";

// Every staff page checks the login on the server before showing anything,
// so it waits for the server on purpose (no instant navigation).
export const instant = false;

export default async function ReceiptPage({ params }: PageProps<"/receipts/[id]">) {
  const staff = await getStaff();
  const { id } = await params;
  const [p, clinic, logoVersion] = await Promise.all([getReceipt(id), getClinicSettings(), getLogoVersion()]);
  if (!p) notFound();

  const t = await getTranslations("receipt");
  const tMethod = await getTranslations("paymentMethod");
  const tBack = await getTranslations("back");
  const inv = p.invoice;
  const tMoney = await getTranslations("bookingTypes");
  // "25,000 MMK" / "25,000 ကျပ်", from the translation files
  const mmk = (n: number) => tMoney("amount", { amount: formatKyat(n) });
  // As of this receipt: every payment and reversal up to and including it.
  const paidSoFar = inv.payments.filter((x) => x.receiptNumber <= p.receiptNumber).reduce((s, x) => s + x.amount, 0);
  const remaining = Math.max(inv.total - paidSoFar, 0);
  const isReversal = p.kind === "REVERSAL";

  return (
    <>
      <StaffHeader staff={staff} />
      <main className="mx-auto flex w-full max-w-7xl flex-col gap-4 p-4 md:p-6 print:p-0">
        <div className="flex flex-wrap gap-2 print:hidden">
          <Link href={`/invoices/${inv.id}`} className={buttonVariants({ variant: "outline" })}>
            <ArrowLeft aria-hidden /> {tBack("invoice")}
          </Link>
          <PrintButton label={t("print")} />
        </div>

        <article className="mx-auto flex w-full max-w-xl flex-col gap-4 rounded-lg border p-6 text-sm print:max-w-none print:border-0 print:p-0">
          <header className="flex flex-col items-center gap-0.5 border-b pb-3 text-center">
            {logoVersion && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={`/clinic-logo?v=${logoVersion}`} alt="" className="mb-1 max-h-14 max-w-40 object-contain" />
            )}
            <p className="text-lg font-semibold">{clinic.name}</p>
            {clinic.address && <p className="whitespace-pre-line text-xs text-muted-foreground">{clinic.address}</p>}
            {clinic.phone && <p className="text-xs text-muted-foreground">{t("phone", { phone: clinic.phone })}</p>}
            <p className="mt-2 text-base font-semibold">{isReversal ? t("reversalTitle") : t("title")}</p>
            <p className="font-mono">{receiptLabel(p.receiptNumber)}</p>
          </header>

          {/* Reversed later: say so clearly. */}
          {p.reversedBy && (
            <p className="rounded-md border-2 border-foreground px-3 py-2 text-center font-semibold">
              {t("reversedBanner", {
                receipt: receiptLabel(p.reversedBy.receiptNumber),
                when: formatMoment(p.reversedBy.receivedAt),
                reason: p.reversedBy.reason ?? "",
              })}
            </p>
          )}

          <dl className="grid grid-cols-[9rem_1fr] gap-x-4 gap-y-1">
            <dt className="text-muted-foreground">{t("date")}</dt>
            <dd>{formatMoment(p.receivedAt)}</dd>
            <dt className="text-muted-foreground">{t("patient")}</dt>
            <dd>
              {inv.patient.fullName} ({patientLabel(inv.patient.patientNumber)})
            </dd>
            <dt className="text-muted-foreground">{t("invoice")}</dt>
            <dd>{invoiceLabel(inv.invoiceNumber)}</dd>
            {inv.appointment && (
              <>
                <dt className="text-muted-foreground">{t("visitDate")}</dt>
                <dd>{formatCalendarDate(clinicDateAndMinute(inv.appointment.startsAt).date)}</dd>
                <dt className="text-muted-foreground">{t("dentist")}</dt>
                <dd>{inv.appointment.dentist.name}</dd>
              </>
            )}
            {isReversal && p.reverses && (
              <>
                <dt className="text-muted-foreground">{t("reverses")}</dt>
                <dd>
                  {receiptLabel(p.reverses.receiptNumber)} · {p.reason}
                </dd>
              </>
            )}
          </dl>

          <table className="w-full">
            <thead className="border-b text-left text-xs text-muted-foreground">
              <tr>
                <th className="pb-1 font-medium">{t("item")}</th>
                <th className="pb-1 text-right font-medium">{t("qty")}</th>
                <th className="pb-1 text-right font-medium">{t("amount")}</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {inv.items.map((i) => (
                <tr key={i.id}>
                  <td className="py-1">
                    {i.description}
                    {i.quantity > 1 && <span className="text-xs text-muted-foreground"> × {formatKyat(i.unitPrice)}</span>}
                  </td>
                  <td className="py-1 text-right">{i.quantity}</td>
                  <td className="py-1 text-right">{formatKyat(i.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <dl className="ml-auto grid w-full max-w-72 grid-cols-[1fr_auto] gap-x-6 gap-y-1 tabular-nums">
            {inv.discountAmount > 0 && (
              <>
                <dt className="text-muted-foreground">{t("subtotal")}</dt>
                <dd className="text-right">{mmk(inv.subtotal)}</dd>
                <dt className="text-muted-foreground">
                  {t("discount")}
                  {inv.discountPercent !== null && ` (${inv.discountPercent}%)`}
                </dt>
                <dd className="text-right">− {mmk(inv.discountAmount)}</dd>
              </>
            )}
            <dt className="font-semibold">{t("total")}</dt>
            <dd className="text-right font-semibold">{mmk(inv.total)}</dd>
            <dt className="border-t pt-2 font-semibold">{isReversal ? t("reversed") : t("thisPayment")}</dt>
            <dd className="border-t pt-2 text-right font-semibold">{mmk(p.amount)}</dd>
            <dt className="text-muted-foreground">{t("method")}</dt>
            <dd className="text-right">{tMethod(p.method)}</dd>
            <dt className="text-muted-foreground">{t("paidSoFar")}</dt>
            <dd className="text-right">{mmk(paidSoFar)}</dd>
            <dt className="text-muted-foreground">{t("remaining")}</dt>
            <dd className="text-right">{mmk(remaining)}</dd>
          </dl>

          {p.note && <p className="text-xs text-muted-foreground">{t("note", { note: p.note })}</p>}
          <footer className="flex flex-col items-center gap-0.5 border-t pt-3 text-xs text-muted-foreground">
            {clinic.openingHours && <p>{t("openingHours", { hours: clinic.openingHours })}</p>}
            {clinic.receiptFooter && <p>{clinic.receiptFooter}</p>}
          </footer>
        </article>
      </main>
    </>
  );
}
