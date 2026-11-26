// Dentists, in two tabs:
// - Calendar (the default): a week of working hours, one colour per dentist,
//   optionally for one dentist only (?dentist=<id>).
// - All dentists (?view=list): the list with each dentist's weekly hours.
import { Plus } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { getStaff } from "@/lib/auth/staff";
import { listDentists } from "@/lib/dentists/queries";
import { describeShiftPeriod, formatInterval } from "@/lib/dentists/format";
import { todayInClinic } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { StaffHeader } from "@/components/staff-header";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { WeekPanel } from "./week-panel";

// Every staff page checks the login on the server before showing anything,
// so it waits for the server on purpose (no instant navigation).
export const instant = false;

export default async function DentistsPage({ searchParams }: PageProps<"/dentists">) {
  const staff = await getStaff();
  const t = await getTranslations("dentists");
  const params = await searchParams;
  const view = params.view === "list" ? "list" : "calendar";

  return (
    <>
      <StaffHeader staff={staff} />
      <main className="mx-auto flex w-full max-w-7xl flex-col gap-4 p-4 md:p-6">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold">{t("title")}</h1>
          {staff.role === "admin" && (
            <Link href="/dentists/new" className={buttonVariants({ className: "ml-auto" })}>
              <Plus aria-hidden /> {t("newDentist")}
            </Link>
          )}
        </div>

        <nav aria-label={t("title")} className="flex gap-1 border-b">
          {(
            [
              ["calendar", "/dentists", t("tabCalendar")],
              ["list", "/dentists?view=list", t("allDentists")],
            ] as const
          ).map(([key, href, label]) => (
            <Link
              key={key}
              href={href}
              aria-current={view === key ? "page" : undefined}
              className={cn(
                "-mb-px border-b-2 px-3 py-2 text-sm font-medium",
                view === key
                  ? "border-primary text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {label}
            </Link>
          ))}
        </nav>

        {view === "calendar" ? (
          <WeekPanel params={params} basePath="/dentists" />
        ) : (
          <ListTab isAdmin={staff.role === "admin"} />
        )}
      </main>
    </>
  );
}

async function ListTab({ isAdmin }: { isAdmin: boolean }) {
  const t = await getTranslations("dentists");
  const tDay = await getTranslations("weekday");
  const dentists = await listDentists();
  const today = todayInClinic();

  if (dentists.length === 0) {
    return (
      <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
        {isAdmin ? t("noneAdmin") : t("none")}
      </p>
    );
  }

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">{t("allDentists")}</h2>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("name")}</TableHead>
            <TableHead>{t("weeklyHours")}</TableHead>
            <TableHead>{t("status")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {dentists.map((d) => (
            <TableRow key={d.id} className={d.active ? "" : "text-muted-foreground"}>
              <TableCell>
                <span className="flex items-center gap-2">
                  <span aria-hidden className="size-3 shrink-0 rounded-full" style={{ backgroundColor: d.color }} />
                  <Link href={`/dentists/${d.id}`} className="font-medium underline-offset-4 hover:underline">
                    {d.name}
                  </Link>
                </span>
              </TableCell>
              <TableCell className="whitespace-normal">
                {d.shifts.length === 0
                  ? t("noHours")
                  : d.shifts
                      .map((s) => {
                        const period = describeShiftPeriod(s, today, t);
                        return `${tDay(`short.${s.weekday}`)} ${formatInterval(s.startMinute, s.endMinute)}${period ? ` (${period})` : ""}`;
                      })
                      .join(" · ")}
              </TableCell>
              <TableCell>
                {d.active ? <Badge variant="outline">{t("active")}</Badge> : <Badge variant="secondary">{t("inactive")}</Badge>}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </section>
  );
}
