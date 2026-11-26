// Booking types (Checkup, Scaling, Filling…) with their usual length and
// price. Every staff member can see the list (handy when a patient phones to
// ask a price); only the admin can add, change or delete.
import { Plus } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { getStaff } from "@/lib/auth/staff";
import { listBookingTypes } from "@/lib/booking-types/queries";
import { durationKey, splitDuration } from "@/lib/booking-types/durations";
import { priceText } from "@/lib/booking-types/price";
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

// Every staff page checks the login on the server before showing anything,
// so it waits for the server on purpose (no instant navigation).
export const instant = false;

export default async function BookingTypesPage() {
  const staff = await getStaff();
  const t = await getTranslations("bookingTypes");
  const tCommon = await getTranslations("common");
  const isAdmin = staff.role === "admin";
  const types = await listBookingTypes();

  return (
    <>
      <StaffHeader staff={staff} />
      <main className="mx-auto flex w-full max-w-7xl flex-col gap-4 p-4 md:p-6">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold">{t("title")}</h1>
          {isAdmin && (
            <Link href="/booking-types/new" className={buttonVariants({ className: "ml-auto" })}>
              <Plus aria-hidden /> {t("newType")}
            </Link>
          )}
        </div>
        <p className="text-muted-foreground">{t("intro")}</p>

        {types.length === 0 ? (
          <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
            {isAdmin ? t("noneAdmin") : t("none")}
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("name")}</TableHead>
                <TableHead>{t("duration")}</TableHead>
                <TableHead className="text-right">{t("price")}</TableHead>
                <TableHead>{t("dentists")}</TableHead>
                <TableHead>{t("status")}</TableHead>
                {isAdmin && <TableHead />}
              </TableRow>
            </TableHeader>
            <TableBody>
              {types.map((bt) => {
                // Dentists that can actually take bookings (not deleted, still active).
                const linked = bt.dentists.map((l) => l.dentist).filter((d) => !d.archivedAt);
                const available = linked.filter((d) => d.active);
                return (
                  <TableRow key={bt.id} className={bt.active ? "" : "text-muted-foreground"}>
                    <TableCell>
                      <span className="flex items-center gap-2">
                        <span aria-hidden className="size-3 shrink-0 rounded-full" style={{ backgroundColor: bt.color }} />
                        <span className="font-medium">{bt.name}</span>
                      </span>
                    </TableCell>
                    <TableCell>{t(durationKey(bt.durationMinutes), splitDuration(bt.durationMinutes))}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {(() => {
                        const p = priceText(bt);
                        return t(p.key, p.values);
                      })()}
                    </TableCell>
                    <TableCell className="whitespace-normal">
                      {!bt.restricted ? (
                        <span className="text-muted-foreground">{t("anyDentist")}</span>
                      ) : (
                        <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                          {linked.map((d) => (
                            <span key={d.id} className="flex items-center gap-1.5">
                              <span aria-hidden className="size-2.5 rounded-full" style={{ backgroundColor: d.color }} />
                              {d.name}
                              {!d.active && <span className="text-xs text-muted-foreground">({t("inactiveDentist")})</span>}
                            </span>
                          ))}
                          {available.length === 0 && <Badge variant="destructive">{t("noAvailableDentist")}</Badge>}
                        </span>
                      )}
                    </TableCell>
                    <TableCell>
                      {bt.active ? <Badge variant="outline">{t("active")}</Badge> : <Badge variant="secondary">{t("inactive")}</Badge>}
                    </TableCell>
                    {isAdmin && (
                      <TableCell className="text-right">
                        <Link
                          href={`/booking-types/${bt.id}/edit`}
                          className={buttonVariants({ variant: "outline", size: "sm" })}
                          aria-label={`${tCommon("edit")}: ${bt.name}`}
                        >
                          {tCommon("edit")}
                        </Link>
                      </TableCell>
                    )}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </main>
    </>
  );
}
