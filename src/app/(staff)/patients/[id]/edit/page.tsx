import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getStaff } from "@/lib/auth/staff";
import { getPatient } from "@/lib/patients/queries";
import { patientLabel } from "@/lib/patients/format";
import { formatCalendarDate } from "@/lib/dates";
import { StaffHeader } from "@/components/staff-header";
import { BackLink } from "@/components/back-link";
import { updatePatientAction } from "../../actions";
import { PatientForm } from "../../patient-form";

// Every staff page checks the login on the server before showing anything,
// so it waits for the server on purpose (no instant navigation).
export const instant = false;

export default async function EditPatientPage({ params }: PageProps<"/patients/[id]/edit">) {
  const staff = await getStaff();
  const { id } = await params;
  const patient = await getPatient(id);
  if (!patient) notFound();
  // Deleted patients can't be edited (the admin can restore them first).
  if (patient.archivedAt) redirect(`/patients/${id}`);

  const t = await getTranslations("patientForm");

  const tBack = await getTranslations("back");

  return (
    <>
      <StaffHeader staff={staff} />
      <main className="mx-auto flex w-full max-w-7xl flex-col gap-4 p-4 md:p-6">
        <BackLink href="/patients" label={tBack("patients")} />
        <h1 className="text-2xl font-semibold">
          {t("editTitle", { number: patientLabel(patient.patientNumber) })}
        </h1>
        <PatientForm
          action={updatePatientAction.bind(null, patient.id)}
          version={patient.updatedAt.toISOString()}
          cancelHref={`/patients/${patient.id}`}
          withAlerts
          existingAlerts={patient.medicalAlerts.map((a) => ({ id: a.id, kind: a.kind, details: a.details }))}
          initialValues={{
            fullName: patient.fullName,
            dateOfBirth: patient.dateOfBirth ? formatCalendarDate(patient.dateOfBirth) : "",
            gender: patient.gender ?? "",
            phone: patient.phone,
            address: patient.address ?? "",
            emergencyContactName: patient.emergencyContactName ?? "",
            emergencyContactPhone: patient.emergencyContactPhone ?? "",
            notes: patient.notes ?? "",
          }}
        />
      </main>
    </>
  );
}
