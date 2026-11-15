// Admin only: dentists that were deleted, with a Restore button for mistakes.
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { requireAdmin } from "@/lib/auth/staff";
import { listDeletedDentists } from "@/lib/dentists/queries";
import { formatMoment } from "@/lib/dates";
import { StaffHeader } from "@/components/staff-header";
import { ConfirmAction } from "@/components/confirm-action";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { restoreDentistAction } from "../../dentists/actions";

// Every staff page checks the login on the server before showing anything,
// so it waits for the server on purpose (no instant navigation).
export const instant = false;

export default async function DeletedDentistsPage({ searchParams }: PageProps<"/admin/deleted-dentists">) {
  const staff = await requireAdmin();
  const dentists = await listDeletedDentists();
  const params = await searchParams;
  const t = await getTranslations("admin");
  const tD = await getTranslations("dentist");
  const tCommon = await getTranslations("common");

  return (
    <>
      <StaffHeader staff={staff} />
      <main className="flex flex-col gap-4 p-4">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold">{t("deletedDentists")}</h1>
          <Link href="/admin" className={buttonVariants({ variant: "outline", className: "ml-auto" })}>
            {t("backToAdmin")}
          </Link>
        </div>
        <p className="text-muted-foreground">{t("deletedDentistsIntro")}</p>

        {params.error === "nameTaken" && (
          <Alert variant="destructive">
            <AlertDescription>{t("restoreNameTaken")}</AlertDescription>
          </Alert>
        )}

        {dentists.length === 0 ? (
          <p className="rounded-lg border p-6 text-center text-muted-foreground">{t("deletedDentistsNone")}</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("dentistName")}</TableHead>
                <TableHead>{t("deletedOn")}</TableHead>
                <TableHead>{t("deletedBy")}</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {dentists.map((d) => (
                <TableRow key={d.id}>
                  <TableCell>
                    <span className="flex items-center gap-2">
                      <span aria-hidden className="size-3 rounded-full" style={{ backgroundColor: d.color }} />
                      <Link href={`/dentists/${d.id}`} className="font-medium underline-offset-4 hover:underline">
                        {d.name}
                      </Link>
                    </span>
                  </TableCell>
                  <TableCell>{formatMoment(d.archivedAt!)}</TableCell>
                  <TableCell>{d.deletedBy}</TableCell>
                  <TableCell className="text-right">
                    <ConfirmAction
                      action={restoreDentistAction.bind(null, d.id)}
                      trigger={tD("restore")}
                      title={tD("restoreTitle", { name: d.name })}
                      description={tD("restoreBody")}
                      confirm={tD("restore")}
                      cancel={tCommon("cancel")}
                      size="sm"
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </main>
    </>
  );
}
