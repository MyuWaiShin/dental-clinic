// Admin only: booking types that were deleted, with a Restore button for mistakes.
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { requireAdmin } from "@/lib/auth/staff";
import { listDeletedBookingTypes } from "@/lib/booking-types/queries";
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
import { restoreBookingTypeAction } from "../../booking-types/actions";

// Every staff page checks the login on the server before showing anything,
// so it waits for the server on purpose (no instant navigation).
export const instant = false;

export default async function DeletedBookingTypesPage({ searchParams }: PageProps<"/admin/deleted-booking-types">) {
  const staff = await requireAdmin();
  const types = await listDeletedBookingTypes();
  const params = await searchParams;
  const t = await getTranslations("admin");
  const tForm = await getTranslations("bookingTypeForm");
  const tCommon = await getTranslations("common");

  return (
    <>
      <StaffHeader staff={staff} />
      <main className="flex flex-col gap-4 p-4">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold">{t("deletedBookingTypes")}</h1>
          <Link href="/admin" className={buttonVariants({ variant: "outline", className: "ml-auto" })}>
            {t("backToAdmin")}
          </Link>
        </div>
        <p className="text-muted-foreground">{t("deletedBookingTypesIntro")}</p>

        {params.error === "nameTaken" && (
          <Alert variant="destructive">
            <AlertDescription>{t("restoreBookingTypeNameTaken")}</AlertDescription>
          </Alert>
        )}

        {types.length === 0 ? (
          <p className="rounded-lg border p-6 text-center text-muted-foreground">{t("deletedBookingTypesNone")}</p>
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
              {types.map((bt) => (
                <TableRow key={bt.id}>
                  <TableCell>
                    <span className="flex items-center gap-2">
                      <span aria-hidden className="size-3 rounded-full" style={{ backgroundColor: bt.color }} />
                      <span className="font-medium">{bt.name}</span>
                    </span>
                  </TableCell>
                  <TableCell>{formatMoment(bt.archivedAt!)}</TableCell>
                  <TableCell>{bt.deletedBy}</TableCell>
                  <TableCell className="text-right">
                    <ConfirmAction
                      action={restoreBookingTypeAction.bind(null, bt.id)}
                      trigger={tForm("restore")}
                      title={tForm("restoreTitle", { name: bt.name })}
                      description={tForm("restoreBody")}
                      confirm={tForm("restore")}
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
