// The Today screen: the front desk's home page.
// - At a glance: how many are booked, waiting, in treatment, done, no-show,
//   and the money received today.
// - Today's appointments per dentist, with one-click next steps (arrived,
//   start, finish), late arrivals highlighted (no-show offered after 30
//   minutes), medical alerts and earlier unpaid balances shown, and visits
//   finished without an invoice flagged.
// - The daily summary for closing up: money received today by method.
// Refreshes itself every minute.
import { Plus } from "lucide-react";
import { Printer, ReceiptText, TriangleAlert, Wallet } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { getStaff } from "@/lib/auth/staff";
import { getTodayBoard, paymentsOn, type TodayAppointment } from "@/lib/today/queries";
import { arrivalState, netByMethod, summarisePayments } from "@/lib/today/board";
import { nextSteps } from "@/lib/appointments/status";
import { balanceOf } from "@/lib/payments/payments";
import { formatIntervals, formatInterval } from "@/lib/dentists/format";
import { formatMinutes, isoWeekday } from "@/lib/dentists/schedule";
import { formatCalendarDate, nowInClinic } from "@/lib/dates";
import { formatKyat } from "@/lib/money";
import { patientLabel } from "@/lib/patients/format";
import { ALERT_CLASSES } from "@/lib/patients/alert-style";
import { cn } from "@/lib/utils";
import { StaffHeader } from "@/components/staff-header";
import { AutoRefresh } from "@/components/auto-refresh";
import { ConfirmAction } from "@/components/confirm-action";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { todayStatusAction } from "./calendar/actions";

// Every staff page checks the login on the server before showing anything,
// so it waits for the server on purpose (no instant navigation).
export const instant = false;

const ERRORS = ["changedElsewhere", "notAllowed", "slotTaken", "saveFailed"] as const;

export default async function TodayPage({ searchParams }: PageProps<"/">) {
  const staff = await getStaff();
  const query = await searchParams;
  const t = await getTranslations("today");
  const tDay = await getTranslations("weekday");
  const tMethod = await getTranslations("paymentMethod");
  const tAppt = await getTranslations("appointment");

  const now = nowInClinic();
  const [board, payments] = await Promise.all([getTodayBoard(now.date), paymentsOn(now.date)]);
  const summary = summarisePayments(payments);
  const cashInDrawer = netByMethod(payments).get("CASH") ?? 0;
  const error = ERRORS.find((e) => e === query.error);

  const count = (s: string) => board.appointments.filter((a) => a.status === s).length;
  const greeting = now.minute < 12 * 60 ? "morning" : now.minute < 17 * 60 ? "afternoon" : "evening";
  const tMoney = await getTranslations("bookingTypes");
  // "25,000 MMK" / "25,000 ကျပ်", from the translation files
  const mmk = (n: number) => tMoney("amount", { amount: formatKyat(n) });

  const tiles: [string, number | string, string?][] = [
    [t("tiles.booked"), count("BOOKED")],
    [t("tiles.waiting"), count("ARRIVED"), "ARRIVED"],
    [t("tiles.inTreatment"), count("IN_TREATMENT"), "IN_TREATMENT"],
    [t("tiles.completed"), count("COMPLETED")],
    [t("tiles.noShow"), count("NO_SHOW")],
    [t("tiles.received"), mmk(summary.net)],
  ];

  return (
    <>
      <StaffHeader staff={staff} />
      <AutoRefresh seconds={60} />
      <main className="mx-auto flex w-full max-w-7xl flex-col gap-5 p-4 md:p-6">
        {/* Greeting, date, quick buttons */}
        <div className="flex flex-wrap items-center gap-3 print:hidden">
          <div>
            <h1 className="text-2xl font-semibold">{t(`greeting.${greeting}`, { name: staff.name })}</h1>
            <p className="text-muted-foreground">
              {tDay(`long.${isoWeekday(now.date)}`)} {formatCalendarDate(now.date)}
            </p>
          </div>
          <div className="ml-auto flex flex-wrap gap-2">
            <Link href="/calendar/new" className={buttonVariants()}>
              <Plus aria-hidden /> {t("newAppointment")}
            </Link>
            <Link href="/patients/new" className={buttonVariants({ variant: "outline" })}>
              <Plus aria-hidden /> {t("newPatient")}
            </Link>
          </div>
        </div>

        {error && (
          <Alert variant="destructive" className="print:hidden">
            <AlertDescription>{tAppt(`statusErrors.${error}`)}</AlertDescription>
          </Alert>
        )}

        {/* At a glance */}
        <section aria-label={t("glance")} className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6 print:hidden">
          {tiles.map(([label, value]) => (
            <div key={label} className="rounded-lg border px-3 py-2">
              <p className="text-xs text-muted-foreground">{label}</p>
              <p className="text-xl font-semibold tabular-nums">{value}</p>
            </div>
          ))}
        </section>

        {/* Today's appointments, one section per dentist */}
        <section className="flex flex-col gap-4 print:hidden">
          <h2 className="text-lg font-semibold">{t("appointmentsTitle")}</h2>
          {board.dentists.length === 0 ? (
            <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">{t("nobodyToday")}</p>
          ) : (
            board.dentists.map((d) => {
              const list = board.appointments.filter((a) => a.dentistId === d.id);
              return (
                <Card key={d.id}>
                  <CardHeader>
                    <CardTitle className="flex flex-wrap items-center gap-2 text-base">
                      <span aria-hidden className="size-3 rounded-full" style={{ backgroundColor: d.color }} />
                      {d.name}
                      <span className="text-sm font-normal text-muted-foreground tabular-nums">
                        {d.intervals.length ? formatIntervals(d.intervals) : t("notWorking")}
                      </span>
                      <span className="ml-auto text-sm font-normal text-muted-foreground">
                        {t("count", { count: list.filter((a) => a.status !== "NO_SHOW").length })}
                      </span>
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    {list.length === 0 ? (
                      <p className="text-sm text-muted-foreground">{t("noAppointments")}</p>
                    ) : (
                      <ul className="flex flex-col divide-y rounded-lg border">
                        {list.map((a) => (
                          <Row key={a.id} a={a} nowMinute={now.minute} today={now.date} />
                        ))}
                      </ul>
                    )}
                  </CardContent>
                </Card>
              );
            })
          )}
        </section>

        {/* Daily summary for closing up (this is what prints) */}
        <Card className="max-w-2xl print:max-w-none print:border-0 print:shadow-none">
          <CardHeader>
            <CardTitle className="flex flex-wrap items-center gap-3">
              {t("summary.title", { date: formatCalendarDate(now.date) })}
              <span className="ml-auto print:hidden">
                <Link href="/summary" target="_blank" className={buttonVariants({ variant: "outline" })}>
                  <Printer aria-hidden /> {t("summary.print")}
                </Link>
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 text-sm">
            {summary.methods.length === 0 && summary.reversalCount === 0 ? (
              <p className="text-muted-foreground">{t("summary.none")}</p>
            ) : (
              <table className="w-full tabular-nums">
                <thead className="border-b text-left text-xs text-muted-foreground">
                  <tr>
                    <th className="pb-1 font-medium">{t("summary.method")}</th>
                    <th className="pb-1 text-right font-medium">{t("summary.payments")}</th>
                    <th className="pb-1 text-right font-medium">{t("summary.amount")}</th>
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
                      <td className="py-1">{t("summary.reversals")}</td>
                      <td className="py-1 text-right">{summary.reversalCount}</td>
                      <td className="py-1 text-right">− {mmk(-summary.reversalAmount)}</td>
                    </tr>
                  )}
                </tbody>
                <tfoot className="border-t font-semibold">
                  <tr>
                    <td className="pt-2" colSpan={2}>
                      {t("summary.net")}
                    </td>
                    <td className="pt-2 text-right">{mmk(summary.net)}</td>
                  </tr>
                </tfoot>
              </table>
            )}
            <p className="rounded-md bg-muted/50 px-3 py-2">
              {t("summary.cash", { amount: mmk(cashInDrawer) })}
            </p>
            <p className="text-xs text-muted-foreground">
              {t("summary.printedAt", { when: `${formatCalendarDate(now.date)} ${formatMinutes(now.minute)}`, name: staff.name })}
            </p>
          </CardContent>
        </Card>
      </main>
    </>
  );
}

/** One appointment on the Today screen. */
async function Row({ a, nowMinute, today }: { a: TodayAppointment; nowMinute: number; today: Date }) {
  const t = await getTranslations("today");
  const tStatus = await getTranslations("appointmentStatus");
  const tKind = await getTranslations("alertKind");
  const tAppt = await getTranslations("appointment");
  const tCommon = await getTranslations("common");

  const arrival = arrivalState(a.status, a.start, nowMinute);
  const steps = nextSteps(a.status, today, today);
  const forward = steps.find((s) => s.kind === "forward" && s.to !== "NO_SHOW");
  const version = a.updatedAt.toISOString();
  const invoiceBalance = a.invoice ? balanceOf(a.invoice.total, a.invoice.payments) : null;
  const faded = a.status === "COMPLETED" || a.status === "NO_SHOW";

  return (
    <li
      className={cn(
        "flex flex-col gap-2 px-3 py-2.5 text-sm",
        arrival.late && "border-l-4 border-l-orange-500 bg-orange-50/60 dark:bg-orange-950/20",
        faded && "text-muted-foreground",
      )}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <span className="w-24 font-medium tabular-nums">{formatInterval(a.start, a.end)}</span>
        <span className="flex items-center gap-2">
          <span className="font-mono text-xs text-muted-foreground">{patientLabel(a.patient.patientNumber)}</span>
          <Link href={`/patients/${a.patient.id}?from=today`} className={cn("font-medium underline-offset-4 hover:underline", a.status === "NO_SHOW" && "line-through")}>
            {a.patient.fullName}
          </Link>
        </span>
        <span className="flex items-center gap-1.5 text-muted-foreground">
          <span aria-hidden className="size-2.5 rounded-full" style={{ backgroundColor: a.bookingType.color }} />
          {a.bookingType.name}
        </span>
        {arrival.late && <Badge className="border-transparent bg-orange-500 text-white">{t("late", { minutes: arrival.minutes })}</Badge>}
        <Badge variant="outline">{tStatus(a.status)}</Badge>

        {/* The next step, in one click; then "Open" for everything else. */}
        <span className="ml-auto flex flex-wrap items-center gap-2">
          {forward && (
            <form action={todayStatusAction.bind(null, a.id, a.status, forward.to, version)}>
              <Button type="submit" size="sm">
                {tAppt(`step.${forward.to}`)}
              </Button>
            </form>
          )}
          {arrival.late && arrival.offerNoShow && (
            <ConfirmAction
              action={todayStatusAction.bind(null, a.id, a.status, "NO_SHOW", version)}
              trigger={tAppt("change.noShow")}
              title={tAppt("change.noShowTitle", { name: a.patient.fullName })}
              description={tAppt("change.noShowBody")}
              confirm={tAppt("change.noShow")}
              cancel={tCommon("cancel")}
              size="sm"
            />
          )}
          {/* Finished: the invoice, or a reminder to make one. */}
          {a.status === "COMPLETED" && !a.invoice && (
            <Link href={`/invoices/new?appointment=${a.id}&from=today`} className={buttonVariants({ size: "sm" })}>
              {t("createInvoice")}
            </Link>
          )}
          {a.invoice && invoiceBalance && invoiceBalance.due > 0 && (
            <Link href={`/invoices/${a.invoice.id}?from=today`} className={buttonVariants({ size: "sm", variant: "outline" })}>
              {t("takePayment", { amount: formatKyat(invoiceBalance.due) })}
            </Link>
          )}
          {a.invoice && invoiceBalance && invoiceBalance.due <= 0 && <Badge>{t("paid")}</Badge>}
          <Link href={`/calendar/appointments/${a.id}?from=today`} className={buttonVariants({ size: "sm", variant: "ghost" })}>
            {t("open")}
          </Link>
        </span>
      </div>

      {/* Flags: medical alerts, money owed from earlier visits, no invoice yet. */}
      {(a.patient.medicalAlerts.length > 0 || a.owedBefore > 0 || (a.status === "COMPLETED" && !a.invoice)) && (
        <div className="flex flex-wrap gap-2 pl-0 sm:pl-27">
          {a.patient.medicalAlerts.map((m, i) => (
            <span key={i} className={cn("inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs", ALERT_CLASSES.badge)}>
              <TriangleAlert aria-hidden className="size-3" /> {tKind(m.kind)}: {m.details}
            </span>
          ))}
          {a.owedBefore > 0 && (
            <Link href={`/patients/${a.patient.id}?from=today`} className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-0.5 text-xs underline-offset-4 hover:underline">
              <Wallet aria-hidden className="size-3" /> {t("owedBefore", { amount: formatKyat(a.owedBefore) })}
            </Link>
          )}
          {a.status === "COMPLETED" && !a.invoice && (
            <span className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-0.5 text-xs">
              <ReceiptText aria-hidden className="size-3" /> {t("noInvoice")}
            </span>
          )}
        </div>
      )}
    </li>
  );
}
