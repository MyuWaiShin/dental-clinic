import { getTranslations } from "next-intl/server";
import { getStaff } from "@/lib/auth/staff";
import { StaffHeader } from "@/components/staff-header";
import { createPatientAction } from "../actions";
import { PatientForm } from "../patient-form";

// Every staff page checks the login on the server before showing anything,
// so it waits for the server on purpose (no instant navigation).
export const instant = false;

export default async function NewPatientPage() {
  const staff = await getStaff();
  const t = await getTranslations("patientForm");

  return (
    <>
      <StaffHeader staff={staff} />
      <main className="flex flex-col gap-4 p-4">
        <h1 className="text-2xl font-semibold">{t("newTitle")}</h1>
        <PatientForm action={createPatientAction} cancelHref="/patients" />
      </main>
    </>
  );
}
