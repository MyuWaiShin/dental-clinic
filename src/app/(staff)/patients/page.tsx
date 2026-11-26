// Patient list with search, sorting and a "medical alerts only" filter.
// Everything is in the web address (?q=…&sort=…&alerts=1), so it works with
// Enter, the browser's back button, and links.
import { Plus } from "lucide-react";
import { TriangleAlert, X } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { getStaff } from "@/lib/auth/staff";
import { searchPatients } from "@/lib/patients/queries";
import { StaffHeader } from "@/components/staff-header";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ageInYears, formatCalendarDate, formatMoment } from "@/lib/dates";
import { readPatientSort } from "@/lib/patients/sort";
import { ListOptions } from "./list-options";
import { BookedWeek } from "./booked-week";
import { OwesMoney } from "./owes-money";
import { cn } from "@/lib/utils";

/** The date part (DD/MM/YYYY, Myanmar time) of a moment. */
const formatMomentDate = (d: Date) => formatMoment(d).slice(0, 10);
import { patientLabel } from "@/lib/patients/format";
import { ALERT_CLASSES } from "@/lib/patients/alert-style";

// Every staff page checks the login on the server before showing anything,
// so it waits for the server on purpose (no instant navigation).
export const instant = false;

export default async function PatientsPage({ searchParams }: PageProps<"/patients">) {
  const staff = await getStaff();
  const t = await getTranslations("patients");
  const params = await searchParams;
  // Two tabs: All patients (the list) and Booked this week.
  const view = params.view === "week" ? "week" : params.view === "outstanding" ? "outstanding" : "list";

  const header = (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold">{t("title")}</h1>
        <Link href="/patients/new" className={buttonVariants({ className: "ml-auto" })}>
          <Plus aria-hidden /> {t("newPatient")}
        </Link>
      </div>
      <nav aria-label={t("title")} className="flex gap-1 border-b">
        {(
          [
            ["list", "/patients", t("tabAll")],
            ["week", "/patients?view=week", t("tabWeek")],
            ["outstanding", "/patients?view=outstanding", t("tabOutstanding")],
          ] as const
        ).map(([key, href, label]) => (
          <Link
            key={key}
            href={href}
            aria-current={view === key ? "page" : undefined}
            className={cn(
              "-mb-px border-b-2 px-3 py-2 text-sm font-medium",
              view === key ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {label}
          </Link>
        ))}
      </nav>
    </>
  );

  if (view === "outstanding") {
    return (
      <>
        <StaffHeader staff={staff} />
        <main className="mx-auto flex w-full max-w-7xl flex-col gap-4 p-4 md:p-6">
          {header}
          <OwesMoney />
        </main>
      </>
    );
  }

  if (view === "week") {
    return (
      <>
        <StaffHeader staff={staff} />
        <main className="mx-auto flex w-full max-w-7xl flex-col gap-4 p-4 md:p-6">
          {header}
          <BookedWeek which={params.week === "next" ? "next" : "this"} />
        </main>
      </>
    );
  }

  const q = typeof params.q === "string" ? params.q.slice(0, 100) : "";
  const sort = readPatientSort(params.sort);
  const alertsOnly = params.alerts === "1";
  const patients = await searchPatients(q, { sort, alertsOnly });
  const filtered = q !== "" || alertsOnly;

  return (
    <>
      <StaffHeader staff={staff} />
      <main className="mx-auto flex w-full max-w-7xl flex-col gap-4 p-4 md:p-6">
        {header}

        <form role="search" className="flex flex-wrap items-center gap-3" action="/patients">
          <label htmlFor="q" className="sr-only">
            {t("searchLabel")}
          </label>
          <Input
            id="q"
            name="q"
            type="search"
            defaultValue={q}
            placeholder={t("searchPlaceholder")}
            autoFocus
            autoComplete="off"
            className="max-w-md"
          />
          <Button type="submit" variant="outline">
            {t("search")}
          </Button>
          <ListOptions sort={sort} alertsOnly={alertsOnly} />
          {filtered && (
            <Link href="/patients" className={buttonVariants({ variant: "ghost" })}>
              <X aria-hidden /> {t("showAll")}
            </Link>
          )}
        </form>

        <p className="text-sm text-muted-foreground">
          {q ? t("resultsFor", { query: q }) : alertsOnly ? t("alertsOnlyTitle") : t("allPatients")}
        </p>

        {patients.length === 0 ? (
          <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">{t("noResults")}</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("number")}</TableHead>
                <TableHead>{t("name")}</TableHead>
                <TableHead>{t("phone")}</TableHead>
                <TableHead>{t("birthAndAge")}</TableHead>
                <TableHead>{t("alerts")}</TableHead>
                <TableHead>{t("lastVisit")}</TableHead>
                <TableHead>{t("nextVisit")}</TableHead>
                <TableHead>{t("registered")}</TableHead>
                <TableHead>{t("lastChanged")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {patients.map((p) => (
                <TableRow key={p.id}>
                  <TableCell className="font-mono text-xs">{patientLabel(p.patientNumber)}</TableCell>
                  <TableCell>
                    <Link href={`/patients/${p.id}`} className="font-medium underline-offset-4 hover:underline">
                      {p.fullName}
                    </Link>
                  </TableCell>
                  <TableCell>{p.phone}</TableCell>
                  <TableCell>
                    {p.dateOfBirth
                      ? `${formatCalendarDate(p.dateOfBirth)} (${t("age", { age: ageInYears(p.dateOfBirth) })})`
                      : "—"}
                  </TableCell>
                  <TableCell>
                    {p.medicalAlerts.length > 0 && (
                      <Badge className={ALERT_CLASSES.badge}>
                        <TriangleAlert aria-hidden className="size-3" /> {t("alertCount", { count: p.medicalAlerts.length })}
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="tabular-nums">{p.lastVisit ? formatMomentDate(p.lastVisit) : "—"}</TableCell>
                  <TableCell className="tabular-nums">{p.nextVisit ? formatMoment(p.nextVisit) : "—"}</TableCell>
                  <TableCell className="text-muted-foreground tabular-nums">{formatMomentDate(p.createdAt)}</TableCell>
                  <TableCell className="text-muted-foreground tabular-nums">{formatMomentDate(p.updatedAt)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        {patients.length === 50 && (
          <p className="text-sm text-muted-foreground">{t("limitNote", { count: 50 })}</p>
        )}
      </main>
    </>
  );
}
