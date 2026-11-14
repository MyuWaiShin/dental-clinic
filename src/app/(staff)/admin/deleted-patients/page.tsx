// Admin only: patients deleted by staff, with a Restore button for mistakes.
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { requireAdmin } from "@/lib/auth/staff";
import { listDeletedPatients } from "@/lib/patients/queries";
import { patientLabel } from "@/lib/patients/format";
import { formatMoment } from "@/lib/dates";
import { StaffHeader } from "@/components/staff-header";
import { ConfirmAction } from "@/components/confirm-action";
import { buttonVariants } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { restorePatientAction } from "../../patients/actions";

// Every staff page checks the login on the server before showing anything,
// so it waits for the server on purpose (no instant navigation).
export const instant = false;

export default async function DeletedPatientsPage() {
  const staff = await requireAdmin();
  const patients = await listDeletedPatients();
  const t = await getTranslations("admin");
  const tP = await getTranslations("patients");
  const tPatient = await getTranslations("patient");
  const tCommon = await getTranslations("common");

  return (
    <>
      <StaffHeader staff={staff} />
      <main className="flex flex-col gap-4 p-4">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold">{t("deletedPatients")}</h1>
          <Link href="/admin" className={buttonVariants({ variant: "outline", className: "ml-auto" })}>
            {t("backToAdmin")}
          </Link>
        </div>
        <p className="text-muted-foreground">{t("deletedPatientsIntro")}</p>

        {patients.length === 0 ? (
          <p className="rounded-lg border p-6 text-center text-muted-foreground">{t("deletedNone")}</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{tP("number")}</TableHead>
                <TableHead>{tP("name")}</TableHead>
                <TableHead>{tP("phone")}</TableHead>
                <TableHead>{t("deletedOn")}</TableHead>
                <TableHead>{t("deletedBy")}</TableHead>
                <TableHead />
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
                  <TableCell>{formatMoment(p.archivedAt!)}</TableCell>
                  <TableCell>{p.deletedBy}</TableCell>
                  <TableCell className="text-right">
                    <ConfirmAction
                      action={restorePatientAction.bind(null, p.id)}
                      trigger={tPatient("restore")}
                      title={tPatient("restoreTitle", { name: p.fullName })}
                      description={tPatient("restoreBody")}
                      confirm={tPatient("restore")}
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
