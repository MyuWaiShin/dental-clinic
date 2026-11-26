// Admin only: everyone who can sign in, with their role and whether the
// account is active. Click a name to change it.
import { Plus } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { requireAdmin } from "@/lib/auth/staff";
import { listStaffAccounts } from "@/lib/staff/accounts";
import { clinicDateAndMinute, formatCalendarDate } from "@/lib/dates";
import { StaffHeader } from "@/components/staff-header";
import { BackLink } from "@/components/back-link";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

// Every staff page checks the login on the server before showing anything,
// so it waits for the server on purpose (no instant navigation).
export const instant = false;

export default async function StaffListPage() {
  const staff = await requireAdmin();
  const accounts = await listStaffAccounts();
  const t = await getTranslations("staffAdmin");
  const tRoles = await getTranslations("roles");
  const tBack = await getTranslations("back");

  // Active accounts first, then deactivated ones; oldest first within each.
  const sorted = [...accounts].sort((a, b) => Number(b.active) - Number(a.active));

  return (
    <>
      <StaffHeader staff={staff} />
      <main className="mx-auto flex w-full max-w-7xl flex-col gap-4 p-4 md:p-6">
        <BackLink href="/admin" label={tBack("admin")} />
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold">{t("title")}</h1>
          <Link href="/admin/staff/new" className={buttonVariants({ className: "ml-auto" })}>
            <Plus aria-hidden /> {t("add")}
          </Link>
        </div>
        <p className="max-w-2xl text-muted-foreground">{t("intro")}</p>

        {sorted.length === 0 ? (
          <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">{t("none")}</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("name")}</TableHead>
                <TableHead>{t("email")}</TableHead>
                <TableHead>{t("role")}</TableHead>
                <TableHead>{t("status")}</TableHead>
                <TableHead>{t("added")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sorted.map((a) => (
                <TableRow key={a.id} className={a.active ? undefined : "text-muted-foreground"}>
                  <TableCell>
                    <Link href={`/admin/staff/${a.id}`} className="font-medium underline-offset-4 hover:underline">
                      {a.name}
                    </Link>
                    {a.id === staff.id && <span className="ml-1 text-muted-foreground">{t("you")}</span>}
                  </TableCell>
                  <TableCell>{a.email}</TableCell>
                  <TableCell>{a.role ? tRoles(a.role) : t("roleNone")}</TableCell>
                  <TableCell>
                    <Badge variant={a.active ? "secondary" : "outline"}>{a.active ? t("active") : t("inactive")}</Badge>
                  </TableCell>
                  <TableCell>{formatCalendarDate(clinicDateAndMinute(a.createdAt).date)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </main>
    </>
  );
}
