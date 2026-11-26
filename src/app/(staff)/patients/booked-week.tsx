// "Booked this week" on the Patients page: everyone with an appointment still
// to come this week (today to Sunday) or next week (Monday to Sunday),
// grouped by day, with their phone number as a call link.
import { Phone, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { appointmentsBetween } from "@/lib/appointments/queries";
import { formatInterval } from "@/lib/dentists/format";
import { isoWeekday, startOfWeek } from "@/lib/dentists/schedule";
import { addDays, formatCalendarDate, todayInClinic } from "@/lib/dates";
import { patientLabel } from "@/lib/patients/format";
import { ALERT_CLASSES } from "@/lib/patients/alert-style";
import { phoneCallHref } from "@/lib/phone";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";

export async function BookedWeek({ which }: { which: "this" | "next" }) {
  const t = await getTranslations("bookedWeek");
  const tDay = await getTranslations("weekday");
  const tStatus = await getTranslations("appointmentStatus");

  const today = todayInClinic();
  const monday = startOfWeek(today);
  const from = which === "this" ? today : addDays(monday, 7);
  const to = which === "this" ? addDays(monday, 6) : addDays(monday, 13);
  const rows = await appointmentsBetween(from, to);

  // Group by day, in date order.
  const days = new Map<number, typeof rows>();
  for (const r of rows) {
    const key = r.date.getTime();
    days.set(key, [...(days.get(key) ?? []), r]);
  }
  const patients = new Set(rows.map((r) => r.patient.id)).size;

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex gap-1 rounded-lg border p-1" role="group" aria-label={t("which")}>
          {(["this", "next"] as const).map((w) => (
            <Link
              key={w}
              href={w === "this" ? "/patients?view=week" : "/patients?view=week&week=next"}
              aria-current={which === w ? "true" : undefined}
              className={cn(
                "rounded-md px-3 py-1 text-sm",
                which === w ? "bg-muted font-medium text-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {t(`week.${w}`)}
            </Link>
          ))}
        </div>
        <span className="text-sm text-muted-foreground">
          {formatCalendarDate(from)} – {formatCalendarDate(to)} · {t("count", { appointments: rows.length, patients })}
        </span>
      </div>

      {rows.length === 0 ? (
        <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">{t("none")}</p>
      ) : (
        [...days.entries()].map(([key, list]) => {
          const date = new Date(key);
          return (
            <div key={key} className="flex flex-col gap-1.5">
              <h2 className="text-sm font-semibold">
                {tDay(`long.${isoWeekday(date)}`)} {formatCalendarDate(date)}
                {date.getTime() === today.getTime() && (
                  <span className="ml-2 font-normal text-muted-foreground">({t("today")})</span>
                )}
              </h2>
              <ul className="flex flex-col divide-y rounded-lg border">
                {list.map((a) => (
                  <li key={a.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-3 py-2 text-sm">
                    <Link
                      href={`/calendar/appointments/${a.id}`}
                      className="w-24 tabular-nums text-muted-foreground underline-offset-4 hover:underline"
                    >
                      {formatInterval(a.start, a.end)}
                    </Link>
                    <span className="flex min-w-48 items-center gap-2">
                      <span className="font-mono text-xs text-muted-foreground">{patientLabel(a.patient.patientNumber)}</span>
                      <Link href={`/patients/${a.patient.id}`} className="font-medium underline-offset-4 hover:underline">
                        {a.patient.fullName}
                      </Link>
                      {a.patient._count.medicalAlerts > 0 && (
                        <Badge className={ALERT_CLASSES.badge} title={t("hasAlerts")}>
                          <TriangleAlert aria-label={t("hasAlerts")} className="size-3" />
                        </Badge>
                      )}
                    </span>
                    {/* Click to call (on a phone, or a computer with a calling app). */}
                    <a
                      href={phoneCallHref(a.patient.phone)}
                      className="inline-flex items-center gap-1 tabular-nums underline-offset-4 hover:underline"
                      aria-label={t("call", { name: a.patient.fullName, phone: a.patient.phone })}
                    >
                      <Phone aria-hidden className="size-3.5 text-muted-foreground" /> {a.patient.phone}
                    </a>
                    <span className="flex items-center gap-1.5 text-muted-foreground">
                      <span aria-hidden className="size-2.5 rounded-full" style={{ backgroundColor: a.bookingType.color }} />
                      {a.bookingType.name}
                    </span>
                    <span className="flex items-center gap-1.5 text-muted-foreground">
                      <span aria-hidden className="size-2.5 rounded-full" style={{ backgroundColor: a.dentist.color }} />
                      {a.dentist.name}
                    </span>
                    {a.status !== "BOOKED" && (
                      <Badge variant="outline" className="ml-auto">
                        {tStatus(a.status)}
                      </Badge>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          );
        })
      )}
    </section>
  );
}
