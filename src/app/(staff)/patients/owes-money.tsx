// "Outstanding balances" on the Patients page: everyone with something
// remaining on their invoices, largest first, with a call link and the
// oldest unpaid date.
import { Phone } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { listOwing } from "@/lib/invoices/queries";
import { clinicDateAndMinute, formatCalendarDate } from "@/lib/dates";
import { formatKyat } from "@/lib/money";
import { patientLabel } from "@/lib/patients/format";
import { phoneCallHref } from "@/lib/phone";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export async function OwesMoney() {
  const t = await getTranslations("owesMoney");
  const tMoney = await getTranslations("bookingTypes");
  const rows = await listOwing();
  const total = rows.reduce((sum, r) => sum + r.remaining, 0);

  if (rows.length === 0) {
    return <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">{t("none")}</p>;
  }
  return (
    <section className="flex flex-col gap-3">
      <p className="text-sm text-muted-foreground">{t("intro")}</p>
      <p className="font-medium">{t("total", { amount: formatKyat(total), count: rows.length })}</p>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("patient")}</TableHead>
            <TableHead>{t("phone")}</TableHead>
            <TableHead className="text-right">{t("remaining")}</TableHead>
            <TableHead className="text-right">{t("invoices")}</TableHead>
            <TableHead>{t("oldest")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.patient.id}>
              <TableCell>
                <span className="mr-2 font-mono text-xs text-muted-foreground">{patientLabel(r.patient.patientNumber)}</span>
                <Link href={`/patients/${r.patient.id}`} className="font-medium underline-offset-4 hover:underline">
                  {r.patient.fullName}
                </Link>
                {r.patient.archivedAt && <span className="ml-2 text-xs text-muted-foreground">({t("deleted")})</span>}
              </TableCell>
              <TableCell>
                <a
                  href={phoneCallHref(r.patient.phone)}
                  className="inline-flex items-center gap-1 tabular-nums underline-offset-4 hover:underline"
                  aria-label={t("call", { name: r.patient.fullName, phone: r.patient.phone })}
                >
                  <Phone aria-hidden className="size-3.5 text-muted-foreground" /> {r.patient.phone}
                </a>
              </TableCell>
              <TableCell className="text-right font-medium tabular-nums">{tMoney("amount", { amount: formatKyat(r.remaining) })}</TableCell>
              <TableCell className="text-right tabular-nums">{r.invoices}</TableCell>
              <TableCell className="tabular-nums">{formatCalendarDate(clinicDateAndMinute(r.oldest).date)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </section>
  );
}
