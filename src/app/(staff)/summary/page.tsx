// The daily summary, on its own printable page: /summary (today) or
// /summary?date=DD-MM-YYYY. Money received by method, reversals, the total
// and the cash for the drawer, then every payment of the day. Opens in a new
// tab from the Today screen, so printing works even from a preview window.
// The menu and buttons don't print.
import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { getStaff } from "@/lib/auth/staff";
import { getClinicSettings } from "@/lib/clinic/settings";
import { paymentsOn } from "@/lib/today/queries";
import { netByMethod, summarisePayments } from "@/lib/today/board";
import { receiptLabel } from "@/lib/payments/payments";
import { invoiceLabel } from "@/lib/invoices/totals";
import { formatMinutes, isoWeekday } from "@/lib/dentists/schedule";
import { addDays, clinicDateAndMinute, formatCalendarDate, nowInClinic, parseDayMonthYear, toDateParam } from "@/lib/dates";
import { formatKyat } from "@/lib/money";
import { patientLabel } from "@/lib/patients/format";
import { cn } from "@/lib/utils";
import { StaffHeader } from "@/components/staff-header";
import { PrintButton } from "@/components/print-button";
import { buttonVariants } from "@/components/ui/button";

// Every staff page checks the login on the server before showing anything,
// so it waits for the server on purpose (no instant navigation).
export const instant = false;

export default async function SummaryPage({ searchParams }: PageProps<"/summary">) {
  const staff = await getStaff();
  const query = await searchParams;
  const t = await getTranslations("today.summary");
  const tMethod = await getTranslations("paymentMethod");
  const tDay = await getTranslations("weekday");

  const now = nowInClinic();
  const parsed = typeof query.date === "string" ? parseDayMonthYear(query.date) : null;
  const date = parsed?.ok ? parsed.date : now.date;
  const isToday = date.getTime() === now.date.getTime();

  const [clinic, payments] = await Promise.all([getClinicSettings(), paymentsOn(date)]);
  const summary = summarisePayments(payments);
  const cash = netByMethod(payments).get("CASH") ?? 0;
  const tMoney = await getTranslations("bookingTypes");
  // "25,000 MMK" / "25,000 ကျပ်", from the translation files
  const mmk = (n: number) => tMoney("amount", { amount: formatKyat(n) });

  return (
    <>
      <StaffHeader staff={staff} />
      <main className="mx-auto flex w-full max-w-7xl flex-col gap-4 p-4 md:p-6 print:p-0">
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <Link href={`/summary?date=${toDateParam(addDays(date, -1))}`} className={buttonVariants({ variant: "outline" })}>
            <ChevronLeft aria-hidden /> {t("previousDay")}
          </Link>
          {!isToday && (
            <Link href="/summary" className={buttonVariants({ variant: "outline" })}>
              {t("today")}
            </Link>
          )}
          {!isToday && (
            <Link href={`/summary?date=${toDateParam(addDays(date, 1))}`} className={buttonVariants({ variant: "outline" })}>
              {t("nextDay")} <ChevronRight aria-hidden />
            </Link>
          )}
          <span className="ml-auto">
            <PrintButton label={t("print")} />
          </span>
        </div>

        <article className="mx-auto flex w-full max-w-2xl flex-col gap-4 rounded-lg border p-6 text-sm print:max-w-none print:border-0 print:p-0">
          <header className="flex flex-col items-center gap-0.5 border-b pb-3 text-center">
            <p className="text-lg font-semibold">{clinic.name}</p>
            <p className="text-base font-semibold">{t("pageTitle")}</p>
            <p>
              {tDay(`long.${isoWeekday(date)}`)} {formatCalendarDate(date)}
            </p>
          </header>

          {payments.length === 0 ? (
            <p className="text-center text-muted-foreground">{t("none")}</p>
          ) : (
            <>
              {/* Totals by method */}
              <table className="w-full tabular-nums">
                <thead className="border-b text-left text-xs text-muted-foreground">
                  <tr>
                    <th className="pb-1 font-medium">{t("method")}</th>
                    <th className="pb-1 text-right font-medium">{t("payments")}</th>
                    <th className="pb-1 text-right font-medium">{t("amount")}</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.methods.map((m) => (
                    <tr key={m.method}>
                      <td className="py-1">{tMethod(m.method)}</td>
                      <td className="py-1 text-right">{m.count}</td>
                      <td className="py-1 text-right">{mmk(m.amount)}</td>
                    </tr>
                  ))}
                  {summary.reversalCount > 0 && (
                    <tr className="text-muted-foreground">
                      <td className="py-1">{t("reversals")}</td>
                      <td className="py-1 text-right">{summary.reversalCount}</td>
                      <td className="py-1 text-right">− {mmk(-summary.reversalAmount)}</td>
                    </tr>
                  )}
                </tbody>
                <tfoot className="border-t font-semibold">
                  <tr>
                    <td className="pt-2" colSpan={2}>
                      {isToday ? t("net") : t("netDay")}
                    </td>
                    <td className="pt-2 text-right">{mmk(summary.net)}</td>
                  </tr>
                </tfoot>
              </table>
              <p className="rounded-md bg-muted/50 px-3 py-2">{t("cash", { amount: mmk(cash) })}</p>

              {/* Every payment of the day */}
              <h2 className="pt-2 font-semibold">{t("listTitle")}</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-xs tabular-nums">
                  <thead className="border-b text-left text-muted-foreground">
                    <tr>
                      <th className="pb-1 font-medium">{t("time")}</th>
                      <th className="pb-1 font-medium">{t("receipt")}</th>
                      <th className="pb-1 font-medium">{t("patient")}</th>
                      <th className="pb-1 font-medium">{t("method")}</th>
                      <th className="pb-1 text-right font-medium">{t("amount")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {payments.map((p) => (
                      <tr key={p.id} className={cn(p.kind === "REVERSAL" && "text-muted-foreground")}>
                        <td className="py-1">{formatMinutes(clinicDateAndMinute(p.receivedAt).minute)}</td>
                        <td className="py-1">
                          <Link href={`/receipts/${p.id}`} target="_blank" className="underline-offset-4 hover:underline print:no-underline">
                            {receiptLabel(p.receiptNumber)}
                          </Link>
                        </td>
                        <td className="py-1">
                          {p.patient.fullName} ({patientLabel(p.patient.patientNumber)}) · {invoiceLabel(p.invoice.invoiceNumber)}
                          {p.kind === "REVERSAL" && <span> · {t("reversalNote", { reason: p.reason ?? "" })}</span>}
                        </td>
                        <td className="py-1">{tMethod(p.method)}</td>
                        <td className="py-1 text-right">{mmk(p.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          <footer className="border-t pt-3 text-center text-xs text-muted-foreground">
            {t("printedAt", { when: `${formatCalendarDate(now.date)} ${formatMinutes(now.minute)}`, name: staff.name })}
          </footer>
        </article>
      </main>
    </>
  );
}
