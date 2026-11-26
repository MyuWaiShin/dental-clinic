// One invoice: patient and visit, the lines, discount and total, and the
// history of changes. (Payments and receipts come in Step 6b / 6c.)
import { ReceiptText, Undo2 } from "lucide-react";
import { Notice } from "@/components/notice";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getStaff } from "@/lib/auth/staff";
import { getInvoice, getInvoiceHistory } from "@/lib/invoices/queries";
import { invoiceLabel } from "@/lib/invoices/totals";
import { clinicDateAndMinute, formatCalendarDate, formatMoment } from "@/lib/dates";
import { formatKyat } from "@/lib/money";
import { patientLabel } from "@/lib/patients/format";
import { StaffHeader } from "@/components/staff-header";
import { BackLink } from "@/components/back-link";
import { readFrom, withFrom } from "@/lib/back";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { balanceOf, receiptLabel } from "@/lib/payments/payments";
import { cn } from "@/lib/utils";
import { recordPaymentAction, reversePaymentAction } from "../actions";
import { PaymentForm } from "./payment-form";
import { ReverseForm } from "./reverse-form";

// Every staff page checks the login on the server before showing anything,
// so it waits for the server on purpose (no instant navigation).
export const instant = false;

export default async function InvoicePage({ params, searchParams }: PageProps<"/invoices/[id]">) {
  const staff = await getStaff();
  const { id } = await params;
  const query = await searchParams;
  // Opened from the Today screen? Then "back" leads there.
  const from = readFrom(query.from);
  const inv = await getInvoice(id);
  if (!inv) notFound();
  const history = await getInvoiceHistory(inv.id);

  const t = await getTranslations("invoice");
  const tTypes = await getTranslations("bookingTypes");
  const tBack = await getTranslations("back");
  const amount = (n: number) => tTypes("amount", { amount: formatKyat(n) });
  const visitDate = inv.appointment ? clinicDateAndMinute(inv.appointment.startsAt).date : null;
  const tPay = await getTranslations("payments");
  const tMethod = await getTranslations("paymentMethod");
  const balance = balanceOf(inv.total, inv.payments);
  // The payments themselves; their reversals are shown with them.
  const payments = inv.payments.filter((p) => p.kind === "PAYMENT");

  /** One history line. */
  const describe = (action: string, changes: unknown): string => {
    if (action === "CREATE") return t("history.created");
    const c = (changes ?? {}) as Record<string, unknown>;
    const parts: string[] = [];
    if (Array.isArray(c.items)) parts.push(t("history.items", { before: String(c.items[0]), after: String(c.items[1]) }));
    if (Array.isArray(c.discount)) parts.push(t("history.discount", { before: formatKyat(Number(c.discount[0])), after: formatKyat(Number(c.discount[1])) }));
    if (Array.isArray(c.total)) parts.push(t("history.total", { before: formatKyat(Number(c.total[0])), after: formatKyat(Number(c.total[1])) }));
    return parts.join(" · ") || t("history.changed");
  };

  return (
    <>
      <StaffHeader staff={staff} />
      <main className="mx-auto flex w-full max-w-7xl flex-col gap-4 p-4 md:p-6">
        {from ? (
          <BackLink href="/" label={tBack("today")} />
        ) : (
          <BackLink
            href={inv.appointment ? `/calendar/appointments/${inv.appointment.id}` : `/patients/${inv.patient.id}`}
            label={inv.appointment ? tBack("appointment") : tBack("patients")}
          />
        )}
        <div className="flex flex-wrap items-start gap-3">
          <div>
            <p className="font-mono text-xs text-muted-foreground">{invoiceLabel(inv.invoiceNumber)}</p>
            <h1 className="text-2xl font-semibold">
              <Link href={withFrom(`/patients/${inv.patient.id}`, from)} className="underline-offset-4 hover:underline">
                {inv.patient.fullName}
              </Link>
            </h1>
            <p className="text-sm text-muted-foreground">
              {patientLabel(inv.patient.patientNumber)} · {inv.patient.phone}
              {visitDate && inv.appointment && (
                <>
                  {" · "}
                  {t("visit", { date: formatCalendarDate(visitDate), dentist: inv.appointment.dentist.name })}
                </>
              )}
            </p>
          </div>
          <Link href={withFrom(`/invoices/${inv.id}/edit`, from)} className={buttonVariants({ variant: "outline", className: "ml-auto" })}>
            {t("edit")}
          </Link>
        </div>

        {(query.saved === "created" || query.saved === "edited") && (
          <Notice className="max-w-3xl">{query.saved === "created" ? t("savedCreated") : t("savedEdited")}</Notice>
        )}

        <Card className="max-w-3xl">
          <CardHeader>
            <CardTitle>{t("items")}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-xs text-muted-foreground">
                  <tr>
                    <th className="pb-2 font-medium">{t("description")}</th>
                    <th className="pb-2 text-right font-medium">{t("quantity")}</th>
                    <th className="pb-2 text-right font-medium">{t("unitPrice")}</th>
                    <th className="pb-2 text-right font-medium">{t("amount")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y tabular-nums">
                  {inv.items.map((i) => (
                    <tr key={i.id}>
                      <td className="py-2">{i.description}</td>
                      <td className="py-2 text-right">{i.quantity}</td>
                      <td className="py-2 text-right">{formatKyat(i.unitPrice)}</td>
                      <td className="py-2 text-right">{amount(i.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <dl className="ml-auto grid w-full max-w-xs grid-cols-[1fr_auto] gap-x-6 gap-y-1 text-sm tabular-nums">
              <dt className="text-muted-foreground">{t("subtotal")}</dt>
              <dd className="text-right">{amount(inv.subtotal)}</dd>
              {inv.discountAmount > 0 && (
                <>
                  <dt className="text-muted-foreground">
                    {t("discount")}
                    {inv.discountPercent !== null && ` (${inv.discountPercent}%)`}
                  </dt>
                  <dd className="text-right">− {amount(inv.discountAmount)}</dd>
                  <dt className="col-span-2 text-xs text-muted-foreground">{inv.discountReason}</dt>
                </>
              )}
              <dt className="border-t pt-1 font-semibold">{t("total")}</dt>
              <dd className="border-t pt-1 text-right font-semibold">{amount(inv.total)}</dd>
            </dl>
          </CardContent>
        </Card>

        {/* Payments: the balance, every payment (reversed ones crossed
            through, with why), and "Record payment" while money is owed. */}
        <Card className="max-w-3xl">
          <CardHeader>
            <CardTitle className="flex items-center gap-3">
              {tPay("title")}
              <Badge variant={balance.status === "PAID" ? "default" : "outline"}>{tPay(`status.${balance.status}`)}</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <dl className="grid w-full max-w-xs grid-cols-[1fr_auto] gap-x-6 gap-y-1 text-sm tabular-nums">
              <dt className="text-muted-foreground">{t("total")}</dt>
              <dd className="text-right">{amount(inv.total)}</dd>
              <dt className="text-muted-foreground">{tPay("paid")}</dt>
              <dd className="text-right">{amount(balance.paid)}</dd>
              <dt className="border-t pt-1 font-semibold">{tPay("due")}</dt>
              <dd className="border-t pt-1 text-right font-semibold">{amount(Math.max(balance.due, 0))}</dd>
            </dl>

            {payments.length > 0 && (
              <ul className="flex flex-col divide-y rounded-lg border text-sm">
                {payments.map((p) => {
                  const reversal = p.reversedBy;
                  return (
                    <li key={p.id} className="flex flex-col gap-1 px-3 py-2">
                      <div className={cn("flex flex-wrap items-center gap-x-3 gap-y-1", reversal && "text-muted-foreground")}>
                        <span className="font-mono text-xs">{receiptLabel(p.receiptNumber)}</span>
                        <span className="tabular-nums">{formatMoment(p.receivedAt)}</span>
                        <span>{tMethod(p.method)}</span>
                        <span className={cn("font-medium tabular-nums", reversal && "line-through")}>{amount(p.amount)}</span>
                        <span className="text-xs">{tPay("by", { name: p.createdByName })}</span>
                        {p.note && <span className="text-xs">· {p.note}</span>}
                        <Link href={`/receipts/${p.id}`} target="_blank" className={buttonVariants({ variant: "outline", size: "sm" })}>
                          <ReceiptText aria-hidden /> {tPay("receipt")}
                        </Link>
                        {!reversal && (
                          <span className="ml-auto">
                            <ReverseForm
                              action={reversePaymentAction.bind(null, p.id)}
                              label={tPay("reverseLabel", { receipt: receiptLabel(p.receiptNumber) })}
                            />
                          </span>
                        )}
                      </div>
                      {reversal && (
                        <p className="flex items-start gap-1 text-xs text-muted-foreground">
                          <Undo2 aria-hidden className="mt-0.5 size-3 shrink-0" />
                          {tPay("reversedLine", {
                            receipt: receiptLabel(reversal.receiptNumber),
                            when: formatMoment(reversal.receivedAt),
                            name: reversal.createdByName,
                            reason: reversal.reason ?? "",
                          })}
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}

            <PaymentForm action={recordPaymentAction.bind(null, inv.id)} due={Math.max(balance.due, 0)} />
            {balance.due <= 0 && <p className="text-sm text-muted-foreground">{tPay("nothingOwed")}</p>}
          </CardContent>
        </Card>

        <Card className="max-w-3xl">
          <CardHeader>
            <CardTitle>{t("historyTitle")}</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col gap-2 text-sm">
              {history.map((h) => (
                <li key={String(h.id)} className="flex flex-col gap-0.5">
                  <span className="text-muted-foreground">
                    {formatMoment(h.at)} · {h.actorName}
                  </span>
                  <span>{describe(h.action, h.changes)}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </main>
    </>
  );
}
